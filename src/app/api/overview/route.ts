import { getOverview } from "@/server/services/overview.service";
import { sectorExists } from "@/server/repositories/overview.repository";
import {
  createApiErrorResponse,
  jsonResponse,
  parseOverviewParams,
  RequestValidationError,
} from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const params = parseOverviewParams(new URL(request.url).searchParams);

    if (params.sectorId && !(await sectorExists(params.sectorId))) {
      throw new RequestValidationError([
        {
          parameter: "sectorId",
          message: "sectorId não corresponde a um setor existente.",
        },
      ]);
    }

    return jsonResponse(await getOverview(params));
  } catch (error) {
    return createApiErrorResponse(error);
  }
}