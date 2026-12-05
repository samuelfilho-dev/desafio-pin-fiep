import { connect } from "@/lib/connection";

export async function GET() {
  const client = await connect();
  try {
    const { rows } = await client.query(
      "SELECT cnpj, legal_name FROM companies ORDER BY legal_name",
    );
    return Response.json(rows);
  } finally {
    await client.end();
  }
}
