export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/server") {
    return nextResolve("next/server.js", context);
  }
  if (specifier === "../../../lib/spanish-coverage") {
    return nextResolve("../../../lib/spanish-coverage.ts", context);
  }
  return nextResolve(specifier, context);
}
