// Only run on the disposable database created by marketer-checks.yml.
import assert from "node:assert/strict";
import { randomUUID, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { encode } from "next-auth/jwt";

const db = await mysql.createConnection({
  host: "127.0.0.1", port: 33306, user: "root", password: "ci-only",
  database: "marketer_test", multipleStatements: true
});
try {
  await db.query(`
    CREATE TABLE users (id VARCHAR(36) PRIMARY KEY, email VARCHAR(255), name VARCHAR(255), role VARCHAR(10),
      plan VARCHAR(20), paid_at DATETIME, polar_order_id VARCHAR(64), voice_samples JSON, slots JSON, timezone VARCHAR(64), created_at DATETIME);
    INSERT INTO users (id,email,role,plan,timezone) VALUES ('free','free@example.com','user',NULL,'UTC'),('paid','paid@example.com','user','lifetime','UTC');
    CREATE TABLE tweets (user_id VARCHAR(36));
    CREATE TABLE drafts (id VARCHAR(36), user_id VARCHAR(36), hook TEXT, source_text TEXT, format VARCHAR(10), status VARCHAR(20), posted_at DATETIME,
      tweet_id VARCHAR(32), body TEXT, approved_at DATETIME, source_url TEXT, outputs JSON, final_text TEXT,
      scheduled_at DATETIME, attempts INT, error VARCHAR(255), linkedin_post_urn VARCHAR(128), created_at DATETIME);
    CREATE TABLE scheduled_posts (id VARCHAR(36) PRIMARY KEY, draft_id VARCHAR(36), user_id VARCHAR(36), channel VARCHAR(20),
      scheduled_at DATETIME, status VARCHAR(20) DEFAULT 'pending', mode VARCHAR(10), attempts INT, next_attempt_at DATETIME,
      claim_token VARCHAR(36), locked_at DATETIME, linkedin_post_urn VARCHAR(128), post_url TEXT, last_error TEXT,
      posted_at DATETIME, cancelled_at DATETIME, created_at DATETIME);
    CREATE TABLE linkedin_accounts (user_id VARCHAR(36), person_urn VARCHAR(128), access_token_enc TEXT, expires_at DATETIME, name VARCHAR(255), connected_at DATETIME);
    INSERT INTO linkedin_accounts VALUES ('paid','fixture','unused',NULL,'Test',UTC_TIMESTAMP());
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

  // Local fixture sessions only. Never connect the test to an external account or provider.
  const salt = "authjs.session-token";
  for (const uid of ["free","paid"]) {
    const session = await encode({salt, secret:process.env.AUTH_SECRET, token:{uid,email:uid+"@example.com"}});
    const request = (path,method="GET",data) => fetch(base+path, {
      method, redirect:"manual", body:JSON.stringify(data),
      headers: {cookie:salt+"="+session,"content-type":"application/json"}
    });
    const profile = {
      businessName:uid, website:"https://example.com", description:"A newsletter for independent business owners.",
      audience:"founders", goals:"Sales", channels:["LinkedIn"], differentiation:"", tone:"", pastActivity:"",
      weeklyFrequency:"3", painPoints:"Finding new customers"
    };
    assert.equal((await request("/api/marketer/profile","PUT",profile)).status,200);
    for (const path of ["","/strategy","/studio","/analytics","/profile"]) {
      const response = await request("/dashboard/marketer"+path);
      assert.equal(response.status,200,uid+path);
      const html = await response.text();
      assert.doesNotMatch(html,/NEXT_HTTP_ERROR_FALLBACK|Application error/);
      if (!path) assert.match(html,/Complete your business profile/);
    }
    await (await request("/dashboard/marketer")).text();
    const [fixed] = await db.execute("SELECT id FROM marketer_tasks WHERE user_id=? AND source='fixed'",[uid]);
    assert.equal(fixed.length,1);
    assert.equal((await request("/api/marketer/tasks","PATCH",{id:fixed[0].id,status:"todo"})).status,200);
    assert.equal((await request("/api/marketer/tasks","PATCH",{id:fixed[0].id,status:"skipped"})).status,404);
    const tracked = randomUUID();
    await db.execute("INSERT INTO growth_links VALUES (?, ?, NULL, 'Studio', 'https://example.com/news', UTC_TIMESTAMP())",[tracked,uid]);
    const text = "Our latest article is ready. Read it here https://reframepost.site/r/"+tracked;
    const content = data => request("/api/marketer/content","POST",data);
    const saved = await content({op:"save",kind:"post",channel:"LinkedIn",title:"Article",text});
    if (uid === "free") {
      assert.equal(saved.status,401);
    } else {
      assert.equal(saved.status,200);
      const {id} = await saved.json();
      const schedule = {op:"approve_schedule",id,text,when:{type:"next"}};
      assert.equal((await content({...schedule,checked:false})).status,400);
      assert.equal((await content({...schedule,checked:true})).status,200);
      const [queued] = await db.execute("SELECT s.status FROM scheduled_posts s JOIN growth_links l ON l.draft_id=s.draft_id WHERE l.id=? AND s.user_id=l.user_id",[tracked]);
      assert.deepEqual(queued.map(r=>r.status),["pending"]);
    }
    const old = await request("/growth?view=Conversions&days=30");
    assert.equal(old.status,307);
    assert.match(old.headers.get("location"),/marketer\/analytics\?view=Conversions&days=30/);
    for (const feature of ["chat","strategy"]) {
      // Paid reaches the missing-provider check. Free stops before any AI request.
      assert.equal((await request("/api/marketer/"+feature,"POST",{})).status,uid==="free"?401:503);
    }
  }
  console.log("Verified signed-in plan gates, profile saves, first-week tasks and legacy redirects");
} finally {
  await db.end();
}
