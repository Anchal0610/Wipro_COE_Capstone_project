import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  createInterface,
  cursorTo,
  moveCursor,
  clearScreenDown,
} from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import chalk from "chalk";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const compose = [
  "compose",
  "-f",
  "docker-compose.yml",
  "-f",
  "docker-compose.dev.yml",
];
const noBuild = process.argv.slice(2).includes("--no-build");
const startedAt = performance.now();
const cancellation = new AbortController();
let interrupted = false;

function run(args, options = {}) {
  return new Promise((resolve, reject) => {
    const starting = args[0] === "up";
    let lastError = "";
    const child = spawn("docker", [...compose, ...args], {
      cwd,
      stdio: starting ? ["inherit", "inherit", "pipe"] : "inherit",
      ...options,
    });
    child.stderr?.on("data", (chunk) => {
      process.stderr.write(chunk);
      lastError = (lastError + chunk).slice(-4000);
    });
    child.once("error", reject);
    child.once("close", (code, signal) => {
      if (code === 0 || (interrupted && signal)) {
        resolve();
        return;
      }
      const hint =
        /port is already allocated|address already in use|ports are not available/i.test(
          lastError,
        )
          ? " A host port is in use. Check the port in Docker's error, then stop the conflicting app or change its port in .env."
          : starting && noBuild
            ? " If the local images are missing or outdated, run npm run dev to build them."
            : "";
      reject(
        new Error(
          `Docker Compose ${args[0]} exited with ${signal ?? code}.${hint}`,
        ),
      );
    });
  });
}

function ensureDockerRunning() {
  try {
    execFileSync("docker", ["info"], { cwd, stdio: "ignore" });
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(
        "Docker CLI was not found. Install Docker Desktop and reopen your terminal.",
      );
    }
    throw new Error(
      "Docker daemon is not running. Start Docker Desktop (and wait until the engine is Running with Linux containers enabled on Windows), then re-run `npm run dev`.",
    );
  }
}

function ensureEnvFile() {
  const envPath = join(cwd, ".env");
  const examplePath = join(cwd, ".env.example");
  if (!existsSync(envPath) && existsSync(examplePath)) {
    copyFileSync(examplePath, envPath);
    console.log(chalk.yellow("Created .env from .env.example"));
  }
}

function publishedPort(services, serviceName, targetPort) {
  const service = services.find(({ Service }) => Service === serviceName);
  const port = service?.Publishers?.find(
    ({ TargetPort, PublishedPort, Protocol }) =>
      TargetPort === targetPort && PublishedPort > 0 && Protocol === "tcp",
  );
  if (!port) {
    throw new Error(
      `Docker Compose did not publish ${serviceName} port ${targetPort}/tcp.`,
    );
  }
  return port.PublishedPort;
}

async function waitForHttp(services) {
  const frontendPort = publishedPort(services, "frontend", 80);
  const s3Port = publishedPort(services, "object-storage", 8333);
  const endpoints = ["auth", "courses", "enrollments"].map((route) => [
    `http://127.0.0.1:${frontendPort}/api/${route}/status`,
    200,
  ]);
  // The private S3 endpoint rejects anonymous requests once it is accepting traffic.
  endpoints.push([`http://127.0.0.1:${s3Port}/`, 403]);
  const pending = new Map(endpoints);
  const deadline = Date.now() + 240_000;
  while (pending.size && Date.now() < deadline) {
    await Promise.all(
      [...pending].map(async ([url, status]) => {
        try {
          const signal = AbortSignal.any([
            cancellation.signal,
            AbortSignal.timeout(3000),
          ]);
          const response = await fetch(url, { signal });
          await response.body?.cancel();
          if (response.status === status) pending.delete(url);
        } catch {
          // Retry while the services initialize.
        }
      }),
    );
    if (pending.size)
      await delay(1000, undefined, { signal: cancellation.signal });
  }
  if (pending.size)
    throw new Error(
      `Readiness checks timed out: ${[...pending.keys()].join(", ")}`,
    );
}

function runningServices() {
  const result = execFileSync(
    "docker",
    [...compose, "ps", "--status", "running", "--format", "json"],
    {
      cwd,
      encoding: "utf8",
    },
  ).trim();
  return result.startsWith("[")
    ? JSON.parse(result)
    : result.split(/\r?\n/).filter(Boolean).map(JSON.parse);
}

function formatServices(services) {
  const nonHttp = new Set(["postgres", "redis"]);
  return services.map(({ Service, Publishers }) => {
    const ports = (Publishers ?? [])
      .filter((port) => port.PublishedPort)
      .map(
        ({ PublishedPort }) =>
          `${nonHttp.has(Service) ? "" : "http://"}localhost:${PublishedPort}`,
      );
    return `${Service.padEnd(20)} ${ports.join(", ") || "Compose network"}`;
  });
}

function streamLogs(rows) {
  const output = process.stdout;
  let footerHeight = 0;

  function drawFooter() {
    const lines = ["Running services at startup", ...rows, "Ctrl+C to stop"];
    const format = (line, index) =>
      index === 0 ? chalk.bold.green(line) : chalk.cyan(line);
    const width = Math.max(1, (output.columns || 80) - 1);
    output.write(
      lines
        .map((line, index) =>
          format(output.isTTY ? line.slice(0, width) : line, index),
        )
        .join("\n") + "\n",
    );
    footerHeight =
      output.isTTY && lines.length < output.rows ? lines.length : 0;
  }

  function printLine(line) {
    if (footerHeight) {
      moveCursor(output, 0, -footerHeight);
      cursorTo(output, 0);
      clearScreenDown(output);
    }
    const divider = line.indexOf("|");
    const formatted =
      divider < 0
        ? line
        : chalk.blue(line.slice(0, divider + 1)) + line.slice(divider + 1);
    output.write(formatted + "\n");
    if (footerHeight) drawFooter();
  }

  drawFooter();
  return new Promise((resolve, reject) => {
    const child = spawn(
      "docker",
      [...compose, "logs", "--follow", "--tail", "20", "--no-color"],
      {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on("line", printLine);
    }
    const stop = () => child.kill();
    cancellation.signal.addEventListener("abort", stop, { once: true });
    if (cancellation.signal.aborted) stop();
    child.once("error", reject);
    child.once("close", (code, signal) => {
      cancellation.signal.removeEventListener("abort", stop);
      if (interrupted || code === 0) resolve();
      else
        reject(new Error(`Docker Compose logs exited with ${signal ?? code}`));
    });
  });
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    interrupted = true;
    cancellation.abort();
  });
}

try {
  ensureDockerRunning();
  ensureEnvFile();
  console.log(
    chalk.bold.cyan(
      noBuild
        ? "Starting SkillBridge with cached images…"
        : "Building and starting SkillBridge…",
    ),
  );
  await run(
    [
      "up",
      noBuild ? "--no-build" : "--build",
      "--wait",
      "--wait-timeout",
      "300",
    ],
    {
      signal: cancellation.signal,
    },
  );
  console.log(chalk.cyan("Checking API and storage readiness…"));
  const services = runningServices();
  await waitForHttp(services);
  console.log(
    chalk.bold.green(
      `SkillBridge ready in ${((performance.now() - startedAt) / 1000).toFixed(1)} s`,
    ),
  );
  await streamLogs(formatServices(services));
} catch (error) {
  if (!interrupted) {
    console.error(chalk.red(error.message));
    console.error("Run npm run logs to inspect the services.");
    process.exitCode = 1;
  }
} finally {
  if (interrupted) {
    try {
      await run(["stop"]);
    } catch (error) {
      console.error(chalk.red(error.message));
      process.exitCode = 1;
    }
  }
}
