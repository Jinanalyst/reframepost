// Run against a production build with node tests/discovery.mjs [origin]
import assert from "node:assert/strict";

const site = "https://reframepost.site";
const base = process.argv[2] || "http://127.0.0.1:3000";
async function get(path, accept = "*/*") {
  const response = await fetch(base + path, { headers: { accept }, redirect: "manual" });
  console.log(path, response.status, response.headers.get("content-type"));
  assert.equal(response.status, 200, path);
  return response;
}

const home = await get("/");
console.log(home.headers.get("vary"), home.headers.get("link"));
assert.match(home.headers.get("link") || "", /index\.md/);
const html = await home.text();
assert.match(html, /rel="canonical" href="https:\/\/reframepost\.site\/?"/);
for (const path of ["about", "contact", "privacy", "terms"]) assert.ok(html.includes('href="/' + path + '"'));
const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])["@graph"];
for (const type of ["Organization", "WebSite", "SoftwareApplication", "FAQPage"])
  assert.ok(graph.some(node => node["@type"] === type));
assert.deepEqual(graph.find(node => node["@type"] === "Organization").founder.sameAs, ["https://x.com/chainlabstory"]);
const md = await get("/", "text/markdown");
assert.match(md.headers.get("content-type"), /^text\/markdown/);
const guide = await md.text();
assert.equal(guide, await (await get("/index.md")).text());
assert.match((await get("/", "text/html, text/markdown;q=0")).headers.get("content-type"), /^text\/html/);
const robots = await (await get("/robots.txt")).text();
assert.ok(robots.includes("Sitemap: " + site + "/sitemap.xml"));
assert.match(robots, /Content-Signal: search=yes, ai-train=no/);
const llms = await (await get("/llms.txt")).text();
const urls = [...(await (await get("/sitemap.xml")).text()).matchAll(/<loc>(.*?)<\/loc>/g)];
assert.equal(urls.length, 7);
await Promise.all(urls.map(async ([, url]) => {
  assert.equal(new URL(url).origin, site);
  assert.ok(llms.includes("(" + url + ")"));
  await get(new URL(url).pathname);
}));
const card = await (await get("/.well-known/mcp/server-card.json")).json();
assert.equal(card.endpoint, site + card.transport.endpoint);
async function rpc(method, params, id = 1) {
  const response = await fetch(base + card.transport.endpoint, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id: id ?? undefined }),
  });
  console.log(method, response.status);
  assert.equal(response.status, id === null ? 202 : 200);
  if (id !== null) return response.json();
}
const init = await rpc("initialize", { protocolVersion: card.protocolVersion, capabilities: {}, clientInfo: { name: "check", version: "1" } });
assert.deepEqual(init.result.serverInfo, card.serverInfo);
await rpc("notifications/initialized", {}, null);
assert.deepEqual((await rpc("tools/list")).result.tools, card.tools);
assert.equal((await rpc("tools/call", { name: card.tools[0].name, arguments: {} })).result.content[0].text, guide);
assert.equal((await rpc("tools/call", { name: "unknown" })).error.code, -32602);
console.log("Discovery checks passed");
