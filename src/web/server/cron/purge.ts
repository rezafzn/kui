import { env } from "node:process";
import { purgeCancelled } from "../actions/purge";
import { backend } from "../data/select";

const authorized = (authorization: string | null): boolean => {
  const secret = env["CRON_SECRET"];
  if (secret === undefined || secret === "") return false;
  return authorization === `Bearer ${secret}`;
};

export const runPurgeCron = async (authorization: string | null): Promise<Response> => {
  if (!authorized(authorization)) return new Response("Unauthorized", { status: 401 });
  const data = await backend();
  await purgeCancelled(data);
  return Response.json({ ok: true });
};
