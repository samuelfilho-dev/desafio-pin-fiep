import { getCompanies } from "@/server/services/companies.service";
import { createApiErrorResponse, jsonResponse } from "@/lib/validation";

export async function GET() {
  try {
    return jsonResponse(await getCompanies());
  } catch (error) {
    return createApiErrorResponse(error);
  }
}
