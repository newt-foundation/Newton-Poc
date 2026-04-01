export function run(wasm_args) {
  const args = JSON.parse(wasm_args);
  const address = args.address;
  const apiKey = args.trm_api_key;

  if (!address) {
    return JSON.stringify({ is_sanctioned: true, error: "missing address" });
  }

  if (!apiKey) {
    return JSON.stringify({ is_sanctioned: true, error: "missing trm_api_key" });
  }

  const credential = btoa(apiKey + ":" + apiKey);

  const response = httpFetch({
    url: "https://api.trmlabs.com/public/v2/screening/addresses",
    method: "POST",
    headers: [
      ["Content-Type", "application/json"],
      ["Authorization", "Basic " + credential],
    ],
    body: new TextEncoder().encode(
      JSON.stringify([{ address: address, chain: "ethereum" }])
    ),
  });

  if (response.status !== 200) {
    return JSON.stringify({
      is_sanctioned: true,
      error: "TRM API error: " + response.status,
    });
  }

  const data = JSON.parse(
    new TextDecoder().decode(new Uint8Array(response.body))
  );

  const result = data[0];

  const isSanctioned =
    result?.addressRiskIndicators?.some(
      (r) => r.riskType === "SANCTIONS"
    ) ||
    result?.entities?.some(
      (e) => e.riskScoreLevel === "HIGH" || e.riskScoreLevel === "SEVERE"
    ) ||
    false;

  return JSON.stringify({
    is_sanctioned: isSanctioned,
    risk_score: result?.addressRiskScore ?? null,
  });
}
