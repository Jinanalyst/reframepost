// Only run on the disposable database created by marketer-checks.yml.
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";

const db = await mysql.createConnection({
  host: "127.0.0.1", port: 33306, user: "root", password: "ci-only",
  database: "marketer_test", multipleStatements: true
});
try {
  await db.query(`
    CREATE TABLE growth_profiles (user_id VARCHAR(36) PRIMARY KEY, profile JSON, started DATETIME, completed JSON);
    CREATE TABLE growth_links (id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36), draft_id VARCHAR(36), title VARCHAR(200), destination TEXT, created DATETIME);
    CREATE TABLE growth_events (id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(36), link_id VARCHAR(36), kind VARCHAR(32), amount INT, visitor VARCHAR(64), at_time DATETIME);
    INSERT INTO growth_profiles VALUES
      ('mixed',JSON_OBJECT('Business Name','old','Industry','Software','Main Business Goal','Sales'),UTC_TIMESTAMP(),JSON_ARRAY(11)),
      ('new',JSON_OBJECT('Business Name',REPEAT('a',500),'Weekly Posting Frequency','3'),UTC_TIMESTAMP(),JSON_ARRAY());
  `);
  const link = randomUUID();
  await db.execute("INSERT INTO growth_links VALUES (?, 'mixed', NULL, 'Original', 'https://example.com/offer', UTC_TIMESTAMP())",[link]);
  const migrate = async name => db.query(await readFile("migrations/" + name + ".sql","utf8"));
  await migrate("0007_ai_marketer");
  await db.query("INSERT INTO marketer_profiles (user_id,business_name,description,audience,goals,channels,differentiation,past_activity) VALUES ('mixed','keep','description','audience','',JSON_ARRAY('X'),'','')");
  await migrate("0008_unify_growth_marketer");
  const [rows] = await db.query("SELECT * FROM marketer_profiles ORDER BY user_id");
  assert.equal(rows.length,2);
  assert.equal(rows[0].business_name,"keep");
  assert.equal(rows[0].industry,"Software");
  assert.equal(rows[0].goals,"Sales");
  assert.equal(String(rows[0].legacy_completed).replace(/[\[\]]/g,""),"11");
  assert.equal(rows[1].business_name.length,500);
  assert.equal(rows[1].weekly_frequency,"3");
  for (const op of ["UPDATE growth_profiles SET started=NOW()", "DELETE FROM growth_profiles", "INSERT INTO growth_profiles(user_id) VALUES ('blocked')"]) {
    await assert.rejects(db.query(op), {sqlState:"45000"});
  }
  console.log("Verified 0007 → 0008, overlap, long names and read-only originals");
  const base = "http://127.0.0.1:3000";
  const click = await fetch(base+"/r/"+link, {redirect:"manual",headers:{"user-agent":"Mozilla/5.0"}});
  assert.equal(click.status,302);
  assert.equal(click.headers.get("location"),"https://example.com/offer");
  const token = createHmac("sha256",process.env.GROWTH_SECRET).update(JSON.stringify(["ingest",link])).digest("hex");
  const body = JSON.stringify({link,event:"Signup",visitorId:randomUUID(),eventId:randomUUID()});
  const send = key => fetch(base+"/api/growth/events",{method:"POST",body,headers:{"Content-Type":"application/json",Authorization:"Bearer "+key}});
  assert.equal((await send("invalid")).status,401);
  assert.equal((await send(token)).status,204);
  assert.equal((await send(token)).status,204);
  const [events] = await db.query("SELECT kind FROM growth_events ORDER BY kind");
  assert.deepEqual(events.map(r=>r.kind),["Click","Signup"]);
  console.log("Verified shared link redirect, click recording and event replay");
} finally {
  await db.end();
}
