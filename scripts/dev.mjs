import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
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
const cancellation = new AbortController();
let interrupted = false;
const cliArgs = new Set(process.argv.slice(2));
const fastMode = cliArgs.has("--fast");
const forceBuild = cliArgs.has("--build");
const projectPrefix = basename(cwd)
  .toLowerCase()
  .replace(/[^a-z0-9_-]/g, "");

const serviceSources = {
  "api-gateway": ["pom.xml", "backend/api-gateway"],
  "auth-service": ["pom.xml", "backend/auth-service"],
  "course-service": ["pom.xml", "backend/course-service"],
  "enrollment-service": ["pom.xml", "backend/enrollment-service"],
  "storage-service": ["backend/storage-service"],
  realtime: ["backend/socketio-service"],
  frontend: ["frontend"],
};

const ignoredDirs = new Set(["node_modules", "target", "dist", ".git"]);

function newestMtimeMs(relPath) {
  const full = join(cwd, relPath);
  if (!existsSync(full)) return 0;
  const stat = statSync(full);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let max = stat.mtimeMs;
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    if (ignoredDirs.has(entry.name)) continue;
    const child = newestMtimeMs(join(relPath, entry.name));
    if (child > max) max = child;
  }
  return max;
}

function imageCreatedMs(service) {
  try {
    const out = execFileSync(
      "docker",
      [
        "image",
        "inspect",
        "--format",
        "{{.Created}}",
        `${projectPrefix}-${service}:latest`,
      ],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    return Date.parse(out) || 0;
  } catch {
    return 0;
  }
}

function servicesNeedingBuild(targets) {
  if (forceBuild) return targets;
  return targets.filter((service) => {
    const builtAt = imageCreatedMs(service);
    if (!builtAt) return true;
    const paths = serviceSources[service] || [];
    return paths.some((p) => newestMtimeMs(p) > builtAt);
  });
}

function run(args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", [...compose, ...args], {
      cwd,
      stdio: "inherit",
      ...options,
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0 || (interrupted && signal)) resolve();
      else
        reject(
          new Error(`Docker Compose ${args[0]} exited with ${signal ?? code}`),
        );
    });
  });
}

function ensureDockerRunning() {
  try {
    execFileSync("docker", ["info"], { cwd, stdio: "ignore" });
  } catch {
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
  const storagePort = publishedPort(services, "storage-service", 8085);
  const gatewayPort = publishedPort(services, "api-gateway", 8080);
  const endpoints = ["auth", "courses", "enrollments"].map((route) => [
    `http://127.0.0.1:${gatewayPort}/api/${route}/status`,
    200,
  ]);
  endpoints.push([`http://127.0.0.1:${storagePort}/healthz`, 200]);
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
  return services.map(({ Service, Publishers }) => {
    const ports = (Publishers ?? [])
      .filter((port) => port.PublishedPort)
      .map((port) => `localhost:${port.PublishedPort}`);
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

function runViteDev() {
  return new Promise((resolve, reject) => {
    const child =
      process.platform === "win32"
        ? spawn(
            "cmd.exe",
            ["/d", "/s", "/c", "npm --prefix frontend run dev"],
            {
              cwd,
              stdio: "inherit",
            },
          )
        : spawn("npm", ["--prefix", "frontend", "run", "dev"], {
            cwd,
            stdio: "inherit",
          });
    const stop = () => child.kill();
    cancellation.signal.addEventListener("abort", stop, { once: true });
    if (cancellation.signal.aborted) stop();
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      cancellation.signal.removeEventListener("abort", stop);
      if (interrupted || code === 0) resolve();
      else reject(new Error(`Vite dev server exited with ${signal ?? code}`));
    });
  });
}

try {
  ensureDockerRunning();
  ensureEnvFile();
  const targets = fastMode
    ? [
        "api-gateway",
        "auth-service",
        "course-service",
        "enrollment-service",
        "storage-service",
        "realtime",
      ]
    : Object.keys(serviceSources);
  const toBuild = servicesNeedingBuild(targets);
  if (toBuild.length) {
    console.log(
      chalk.bold.cyan(`Building changed services: ${toBuild.join(", ")}…`),
    );
    await run(["build", ...toBuild], { signal: cancellation.signal });
  } else {
    console.log(chalk.green("All service images up to date (skipping build)."));
  }
  console.log(chalk.bold.cyan("Starting SkillBridge…"));
  const upServices = fastMode
    ? ["api-gateway", "storage-service", "realtime"]
    : [];
  await run(["up", "-d", "--wait", "--wait-timeout", "300", ...upServices], {
    signal: cancellation.signal,
  });
  console.log(chalk.cyan("Checking API and storage readiness…"));
  const services = runningServices();
  await waitForHttp(services);
  if (fastMode) {
    console.log(
      chalk.bold.green(
        "Backend ready! Starting Vite dev server on http://localhost:5173 (HMR enabled)…",
      ),
    );
    await runViteDev();
  } else {
    await streamLogs(formatServices(services));
  }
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
