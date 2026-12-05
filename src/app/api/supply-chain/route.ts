import { getSupplyChain } from "@/server/services/supply-chain.service";
import {
  CompanyNotFoundError,
  createApiErrorResponse,
  jsonResponse,
  parseSupplyChainParams,
} from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const { cnpj } = parseSupplyChainParams(
      new URL(request.url).searchParams,
    );
    const result = await getSupplyChain(cnpj);
    if (!result) {
      throw new CompanyNotFoundError();
    }
    return jsonResponse(result);
  } catch (error) {
    return createApiErrorResponse(error);
  }
}