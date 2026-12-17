import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium, expect } from "@playwright/test";

// Deterministic UI/transport integration, without provider spend or DB writes.
const browser = await chromium.launch({
  executablePath:existsSync("/repl/tools/bin/chromium")?"/repl/tools/bin/chromium":undefined,
  args:["--no-sandbox"],
});
const context=await browser.newContext({baseURL:`https://${process.env.REPLIT_DEV_DOMAIN}`});
const page=await context.newPage();
const requests:any[]=[];
const errors:string[]=[];
page.on("pageerror",e=>errors.push(e.message));
try {
  await page.route("**/api/**",async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==="/api/chat") {
      requests.push(route.request().postDataJSON());
      const events=requests.length===1
        ? [{type:"token",data:"One quick question."},{type:"questions",data:{questionSetId:"fixture",
          questions:[{prompt:"Which project?",options:["Alpha","Beta"],recommendedIndex:0},
            {prompt:"What scope?",options:[]}]}},{type:"done"}]
        : [{type:"token",data:"Your answer was received."},{type:"done"}];
      return route.fulfill({contentType:"text/event-stream",body:events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join("")});
    }
    let data:unknown=[];
    if(path==="/api/auth/me") data={id:999,displayName:"UI Fixture",role:"user",teamIds:[]};
    if(path==="/api/chat-models") data={models:[{id:"claude-sonnet-4-6",name:"Sonnet",provider:"anthropic"}],defaultId:"claude-sonnet-4-6",warnings:[]};
    if(path==="/api/chat-sessions" && route.request().method()==="POST") data={id:999,title:"UI Fixture"};
    if(path==="/api/sprint-settings") data={currentSprintId:null};
    if(path==="/api/live/presence") data=[];
    if(path==="/api/live/events") return route.fulfill({contentType:"text/event-stream",body:": fixture\n\n"});
    return route.fulfill({json:data});
  });
  await page.goto("/");
  await expect(page.getByTestId("input-query")).toBeEnabled();
  await page.getByTestId("input-query").fill("Help plan the launch");
  await page.getByTestId("input-query").press("Enter");
  await expect(page.getByText("Which project?",{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  // Skip all verifies that structured responses retain both model and session.
  await page.getByRole("button",{name:"Skip all",exact:true}).click();
  await expect(page.getByText("Your answer was received.",{exact:true})).toBeVisible();
  assert.equal(requests[1].sessionId,999);
  assert.equal(requests[1].modelId,"claude-sonnet-4-6");
  assert.equal(requests[1].questionResponse.questionSetId,"fixture");
  assert.equal(requests[1].questionResponse.skippedAll,true);
  assert.equal(requests[1].query,undefined);
  assert.deepEqual(errors,[]);
  console.log("Clarifying question UI and structured Skip all transport passed, including model/session preservation and mobile width.");
} finally {await context.close();await browser.close();}
