export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") {
    return nextResolve(new URL("./next-server-shim.mjs", import.meta.url).href, context);
  }
  if (specifier === "@/lib/service-policy") {
    return nextResolve(new URL("../lib/service-policy.ts", import.meta.url).href, context);
  }
  if (specifier === "@/lib/spanish-coverage") {
    return nextResolve(new URL("../lib/spanish-coverage.ts", import.meta.url).href, context);
  }
  return nextResolve(specifier, context);
}
