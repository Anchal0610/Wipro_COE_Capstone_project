import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { QueryState } from "../../components/common/QueryState";
import { useSession } from "../../context/Session";
import { load } from "../Catalog";

export default function EnrollmentChart() {
  const { user } = useSession();
  const summary = useQuery({
    queryKey: ["enrollment-summary", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => load("/enrollments/summary"),
  });
  return (
    <QueryState query={summary}>
      {(data) => {
        const rows = [
          { label: "Enrolled", total: data.enrolled },
          { label: "In progress", total: data.inProgress },
          { label: "Completed", total: data.completed },
          { label: "Cancelled", total: data.cancelled },
        ];
        return (
          <article className="panel">
            <h2>Enrollment by status</h2>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={rows}>
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="total" name="Enrollments" fill="#13664e" />
              </BarChart>
            </ResponsiveContainer>
            <p>{rows.map((row) => `${row.label}: ${row.total}`).join(" · ")}</p>
          </article>
        );
      }}
    </QueryState>
  );
}
