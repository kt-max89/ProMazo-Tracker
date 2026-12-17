import assert from "node:assert/strict";
import { randomUUID,createHash } from "node:crypto";
import { existsSync } from "node:fs";
import bcrypt from "bcrypt";
import { chromium,expect } from "@playwright/test";
import { pool } from "../server/db";
import { oauth,nonce } from "../server/mcp/auth";
import { runOperation } from "../server/mcp/operations";

const base=`https://${process.env.REPLIT_DEV_DOMAIN}`;
const browser=await chromium.launch({executablePath:existsSync("/repl/tools/bin/chromium")?"/repl/tools/bin/chromium":undefined,args:["--no-sandbox"]});
const context=await browser.newContext();
const page=await context.newPage();
const suffix=randomUUID(),password=nonce(),email=`mcp-browser-${suffix}@example.test`;
let userId:number|undefined,clientId:string|undefined,connectionId:string|undefined;
let otherId:number|undefined;
const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
try {
  userId=(await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,$2,'MCP Browser Fixture') RETURNING id",[email,await bcrypt.hash(password,4)])).rows[0].id;
  await page.goto(`${base}/connections`);
  await page.getByTestId("input-email").fill(email);await page.getByTestId("input-password").fill(password);
  await page.getByTestId("button-submit-auth").click();
  await expect(page.getByRole("heading",{name:"Personal connections"})).toBeVisible();
  await expect(page.getByTestId("mcp-current-user")).toHaveText(`Signed in as MCP Browser Fixture · User ID ${userId}`);
  await expect(page.getByText(/Each person must authorize their own connection/)).toBeVisible();
  await page.getByRole("button",{name:"Create personal setup link",exact:true}).click();
  const link=await page.getByRole("textbox",{name:"Personal setup link",exact:true}).inputValue();
  await page.goto(`${base}/connections${new URL(link).hash}`);
  await page.getByRole("button",{name:"Redeem setup link",exact:true}).click();
  await expect.poll(()=>new URL(page.url()).hash).toBe("");
  const registered=await context.request.post(`${base}/register`,{data:{client_name:"Browser protocol fixture",redirect_uris:["https://example.test/callback"],token_endpoint_auth_method:"none"}});
  assert.equal(registered.status(),201);clientId=(await registered.json()).client_id;
  const verifier=nonce();
  const params=new URLSearchParams({client_id:clientId!,response_type:"code",redirect_uri:"https://example.test/callback",
    code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256",
    scope:"tracker:read tracker:write",resource:oauth.resource});
  const begin=await context.request.get(`${base}/authorize?${params}`,{maxRedirects:0});
  assert.equal(begin.status(),302);
  await page.goto(`${base}${begin.headers().location}`);
  await expect(page.getByRole("button",{name:"Allow read-only",exact:true})).toBeEnabled();
  await expect(page.getByText("example.test",{exact:true})).toBeVisible();
  await expect(page.getByTestId("mcp-current-user")).toHaveText(`Connecting as MCP Browser Fixture · User ID ${userId}`);
  await expect(page.getByText(/even if you sign into another account/)).toBeVisible();
  const consentUrl=page.url();
  await page.getByRole("link",{name:"Back to connections",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Personal connections"})).toBeVisible();
  await page.goto(consentUrl);
  await expect(page.getByRole("button",{name:"Allow read-only",exact:true})).toBeEnabled();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.route("https://example.test/callback**",route=>route.fulfill({contentType:"text/html",body:"Connected protocol fixture"}));
  await page.getByRole("button",{name:"Allow read-only",exact:true}).click();
  await expect(page.getByText("Connected protocol fixture",{exact:true})).toBeVisible();
  const redirect=new URL(page.url());
  const exchange=await context.request.post(`${base}/token`,{form:{grant_type:"authorization_code",client_id:clientId!,code:redirect.searchParams.get("code")!,
    code_verifier:verifier,redirect_uri:"https://example.test/callback",resource:oauth.resource}});
  assert.equal(exchange.status(),200);
  const tokens=await exchange.json();
  connectionId=String((await oauth.verifyAccessToken(tokens.access_token)).extra!.connectionId);
  await runOperation(connectionId,"get_current_sprint",{});
  await page.goto(`${base}/connections`);
  await expect(page.getByText("Browser protocol fixture",{exact:true}).first()).toBeVisible();
  await expect(page.getByText("Read completed",{exact:true}).first()).toBeVisible();
  const operationLink=page.getByRole("link",{name:/^Operation /}).first();
  const operationUrl=await operationLink.getAttribute("href");
  assert.ok(operationUrl?.startsWith("/connections?operation="));
  await page.goto(`${base}${operationUrl}`);
  await expect(page.getByRole("button",{name:"Clear operation",exact:true})).toBeVisible();
  await expect(page.getByText("Read completed",{exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.setViewportSize({width:1280,height:900});
  await page.getByRole("button",{name:"Revoke access",exact:true}).click();
  await page.getByRole("alertdialog").getByRole("button",{name:"Revoke access",exact:true}).click();
  await expect(page.getByText("Revoked",{exact:true})).toBeVisible();
  await assert.rejects(oauth.verifyAccessToken(tokens.access_token));
  otherId=(await pool.query("INSERT INTO users(email,password_hash,display_name) VALUES($1,$2,'Other MCP Member') RETURNING id",[`other-${email}`,await bcrypt.hash(password,4)])).rows[0].id;
  await context.request.post(`${base}/api/auth/logout`);
  await page.goto(`${base}/connections`);
  await page.getByTestId("input-email").fill(`other-${email}`);await page.getByTestId("input-password").fill(password);
  await page.getByTestId("button-submit-auth").click();
  await expect(page.getByTestId("mcp-current-user")).toHaveText(`Signed in as Other MCP Member · User ID ${otherId}`);
  const otherBegin=await context.request.get(`${base}/authorize?${params}`,{maxRedirects:0});
  assert.equal(otherBegin.status(),302);
  await page.goto(`${base}${otherBegin.headers().location}`);
  await expect(page.getByTestId("mcp-current-user")).toHaveText(`Connecting as Other MCP Member · User ID ${otherId}`);
  assert.deepEqual(errors,[]);
  console.log("Real signed-in MCP settings, setup, consent, trace and revocation passed on desktop and mobile.");
} finally {
  await context.close();await browser.close();
  if(userId) {
    await pool.query("DELETE FROM mcp_presence WHERE user_id=$1",[userId]);
    await pool.query("DELETE FROM mcp_operations WHERE user_id=$1",[userId]);
    await pool.query("DELETE FROM mcp_state WHERE data->>'userId'=$1 OR data->>'clientId'=$2 OR data->>'client_id'=$2 OR data->>'connectionId'=$3",[String(userId),clientId??"",connectionId??""]);
    await pool.query("DELETE FROM session WHERE sess->'passport'->'user'->>'id'=$1",[String(userId)]);
    await pool.query("DELETE FROM users WHERE id=$1",[userId]);
  }
  if(otherId) {
    await pool.query("DELETE FROM mcp_state WHERE data->>'userId'=$1",[String(otherId)]);
    await pool.query("DELETE FROM session WHERE sess->'passport'->'user'->>'id'=$1",[String(otherId)]);
    await pool.query("DELETE FROM users WHERE id=$1",[otherId]);
  }
  await pool.end();
}
