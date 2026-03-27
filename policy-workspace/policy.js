export async function run(wasm_args) {
  const { address } = JSON.parse(wasm_args);

  const response = await fetch(
    `https://public.chainalysis.com/api/v1/address/${address}`,
    {
      headers: {
        "X-API-Key": secrets.CHAINALYSIS_API_KEY,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    // Fail closed — if Chainalysis is unreachable, block the transaction
    return JSON.stringify({ kyc_passed: false });
  }

  const data = await response.json();
  const sanctioned = (data.identifications ?? []).some(
    (id) => id.category === "sanctions"
  );

  return JSON.stringify({ kyc_passed: !sanctioned });
}
