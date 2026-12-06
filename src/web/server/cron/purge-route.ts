import type { NextRequest } from "next/server";
import { runPurgeCron } from "./purge";

export const purgeCronGet = async (request: NextRequest): Promise<Response> =>
  runPurgeCron(request.headers.get("authorization"));
