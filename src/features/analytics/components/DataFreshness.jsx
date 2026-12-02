import { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE as API } from "../../../config";

function formatStamp(iso) {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : iso.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

export default function DataFreshness() {
  const [stamps, setStamps] = useState({ lms: null, crm: null });

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      axios
        .get(`${API}/analytics/data-freshness`)
        .then((res) => {
          if (!cancelled) {
            setStamps({
              lms: res.data?.lms || null,
              crm: res.data?.crm || null,
            });
          }
        })
        .catch(() => {
          if (!cancelled) setStamps({ lms: null, crm: null });
        });
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-gray-500">
      <span>
        <span className="font-semibold text-gray-600">Latest LMS data</span>{" "}
        {formatStamp(stamps.lms)}
      </span>
      <span>
        <span className="font-semibold text-gray-600">Latest CRM data</span>{" "}
        {formatStamp(stamps.crm)}
      </span>
    </div>
  );
}
