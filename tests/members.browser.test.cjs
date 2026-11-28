// 실행: NODE_PATH에 Playwright 경로를 설정한 뒤 node tests/members.browser.test.cjs
// 독립 브라우저 저장소에서만 검증하며, 예시 업무는 실제 사용자 데이터에 추가하지 않습니다.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const screenshots = path.resolve(process.env.TEAM_SCREENSHOTS || path.join(root, 'screenshots'));
const key = 'team-project-manager:state';
const server = http.createServer((request, response) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
  fs.readFile(file, (error, data) => {
    if (error) return response.writeHead(404).end();
    response.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'})[path.extname(file)] || 'application/octet-stream');
    response.end(data);
  });
});
(async () => {
  let browser, checks = 0;
  const check = async (label, action) => { await action(); checks++; console.log('PASS ' + label); };
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({channel:'chrome',headless:true});
    const context = await browser.newContext({viewport:{width:1440,height:1040},timezoneId:'Asia/Seoul',deviceScaleFactor:1.5});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // 네트워크 없이도 공통 시스템 글꼴로 정상 표시됩니다.
    await context.route('https://cdn.jsdelivr.net/**', route => route.abort());
    await page.clock.setFixedTime(new Date('2026-10-21T03:00:00Z'));
    await page.goto(base + '/members.html');
    await check('초기 팀원 4명과 빈 업무 0%, 공통 메뉴 유지', async () => {
      assert.equal(await page.locator('.member-card').count(),4);
      assert.equal(await page.locator('#member-count').textContent(),'4명');
      assert.equal(await page.locator('#team-percent').textContent(),'0%');
      assert.equal(await page.locator('.site-nav a').count(),6);
    });
    await check('공백 이름 차단, 추가 저장, 새로고침 유지 및 사이드바 갱신',async () => {
      await page.locator('#add-member').click();
      assert.equal(await page.locator('#member-name').evaluate(el=>el===document.activeElement),true);
      await page.locator('#member-name').fill('   '); await page.locator('#save-member').click();
      assert.equal(await page.locator('#member-form-error').isVisible(),true);
      assert.equal(await page.locator('.member-card').count(),4);
      await page.locator('#member-name').fill('추가 팀원'); await page.locator('#member-role').fill('자료 조사');
      await page.locator('#save-member').click(); await page.waitForFunction(()=>!document.querySelector('#member-dialog').open);
      assert.equal(await page.locator('#member-count').textContent(),'5명');
      assert.equal(await page.locator('[data-shell-members] [title="추가 팀원"]').count(),1);
      await page.reload(); assert.equal(await page.locator('.member-card').count(),5);
    });
    await check('수정 시 ID·업무 연결 유지, 취소·Escape 미저장',async () => {
      const original = await page.evaluate(()=>TeamStore.getMembers().data.find(m=>m.id==='member-a'));
      await page.getByRole('button',{name:'이해담 정보 수정'}).click();
      assert.equal(await page.locator('#member-name').inputValue(),'이해담');
      await page.locator('#member-name').fill('저장하지 않을 이름'); await page.locator('#cancel-member').click();
      assert.equal(await page.evaluate(()=>TeamStore.getMembers().data.find(m=>m.id==='member-a').name),'이해담');
      await page.getByRole('button',{name:'이해담 정보 수정'}).click();
      await page.locator('#member-name').fill('이해담 수정'); await page.locator('#member-role').fill('대시보드 · 팀원 관리');
      await page.locator('#save-member').click();
      const updated=await page.evaluate(()=>TeamStore.getMembers().data.find(m=>m.id==='member-a'));
      assert.equal(updated.id,original.id); assert.equal(updated.createdAt,original.createdAt);
      assert.equal(updated.name,'이해담 수정');
      await page.locator('#add-member').click(); await page.keyboard.press('Escape');
      assert.equal(await page.locator('#member-dialog').isVisible(),false);
      assert.equal(await page.locator('#add-member').evaluate(el=>el===document.activeElement),true);
    });
    await check('저장 실패 시 입력 유지, 성공 표시 없이 원본 보존',async () => {
      const before=await page.evaluate(k=>localStorage.getItem(k),key);
      await page.locator('#add-member').click(); await page.locator('#member-name').fill('저장 실패 예시');
      await page.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('test');};});
      await page.locator('#save-member').click();
      assert.equal(await page.locator('#member-dialog').isVisible(),true);
      assert.equal(await page.locator('#member-name').inputValue(),'저장 실패 예시');
      assert.equal(await page.locator('#member-form-error').isVisible(),true);
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before);
      await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet;delete window.originalSet;});
      await page.locator('#cancel-member').click();
    });
    await check('담당 업무·상태·개인 진행률과 전체 진행률 연결',async () => {
      await page.evaluate(()=>{
        const result=(value)=>{if(!value.ok)throw Error(value.error);return value.data;};
        const extras=TeamStore.getMembers().data.filter(m=>!['member-a','member-b','member-c','member-d'].includes(m.id));
        for(const m of extras)result(TeamStore.deleteMember(m.id));
        [['member-a','이해담','대시보드 · 팀원 관리'],['member-b','장훈기','할 일 관리 · 공통 데이터'],['member-c','이지원','일정 관리'],['member-d','임유정','회의록 · 자료실']].forEach(([id,name,role])=>result(TeamStore.updateMember(id,{name,role})));
        result(TeamStore.updateProject({name:'웹프로그래밍 팀프로젝트',deadline:'2026-11-27'}));
        const tasks=[
          ['대시보드 화면 설계','a','done', '2026-10-20'],['팀원 관리 화면 구성','a','doing','2026-10-22'],['팀원 추가·수정 연결','a','todo','2026-10-23'],
          ['할 일 등록 기능 구현','b','done','2026-10-19'],['공통 데이터 규칙 정리','b','done','2026-10-20'],['중간 보고서 통합','b','todo','2026-10-23'],
          ['월별 달력 화면 구성','c','done','2026-10-20'],['일정 등록창 설계','c','doing','2026-10-24'],
          ['회의록 입력 항목 정리','d','done','2026-10-20'],['자료실 목록 화면 설계','d','todo','2026-10-28']];
        tasks.forEach(([title,id,status,dueDate])=>result(TeamStore.addTask({title,assigneeId:'member-'+id,status,dueDate})));
      });
      await page.reload();
      assert.equal(await page.locator('#team-percent').textContent(),'50%');
      assert.equal(await page.locator('#assigned-count').textContent(),'10개');
      const a=page.locator('[data-member-id="member-a"]');
      assert.equal(await a.locator('progress').getAttribute('value'),'33');
      await a.locator('summary').click();assert.equal(await a.locator('.member-task-list li').count(),3);
      assert.match(await a.innerText(),/대시보드 화면 설계/);
    });
    await check('대시보드 요약·마감임박·업무 링크 동작 및 읽기 전용',async () => {
      const before=await page.evaluate(k=>localStorage.getItem(k),key);
      await page.goto(base+'/index.html');
      assert.equal(await page.locator('#progress-percent').textContent(),'50%');
      assert.equal(await page.locator('#metric-total').textContent(),'10');
      assert.equal(await page.locator('#metric-imminent').textContent(),'4');
      assert.equal(await page.locator('#metric-doing').textContent(),'2');
      assert.equal(await page.locator('.member-summary').count(),4);
      assert.equal(await page.locator('#dashboard-project').textContent(),'웹프로그래밍 팀프로젝트 · 팀원 4명');
      await page.locator('#next-month').click();await page.locator('#previous-month').click();
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before);
      await page.locator('#imminent-tasks a').first().click();
      await page.waitForURL(/tasks\.html\?q=/);
      await page.locator('.task-item').first().waitFor({ state: 'visible' });
      assert.equal(await page.locator('.task-item').count(),1);
    });
    await check('수정 후 다른 화면에서도 팀원 이름 변경 반영',async () => {
      await page.goto(base+'/members.html');await page.getByRole('button',{name:'이해담 정보 수정'}).click();
      await page.locator('#member-name').fill('이해담 변경');await page.locator('#save-member').click();
      await page.goto(base+'/index.html');assert.match(await page.locator('#dashboard-members').innerText(),/이해담 변경/);
      await page.goto(base+'/tasks.html');assert.equal(await page.locator('.task-avatar[aria-label="이해담 변경"]').count(),3);
      await page.goto(base+'/members.html');await page.getByRole('button',{name:'이해담 변경 정보 수정'}).click();
      await page.locator('#member-name').fill('이해담');await page.locator('#save-member').click();
    });
    fs.mkdirSync(screenshots,{recursive:true});
    await page.goto(base+'/index.html');await page.screenshot({path:path.join(screenshots,'01_대시보드_예시.png'),fullPage:true});
    await page.goto(base+'/members.html');await page.screenshot({path:path.join(screenshots,'02_팀원관리_예시.png'),fullPage:true});
    await page.locator('#add-member').click();await page.locator('#member-name').fill('김민수');await page.locator('#member-role').fill('발표 자료 정리');
    await page.screenshot({path:path.join(screenshots,'03_팀원추가_입력창.png')});await page.locator('#cancel-member').click();
    await page.locator('[data-member-id="member-a"] summary').click();
    await page.screenshot({path:path.join(screenshots,'04_팀원별_담당업무.png'),fullPage:true});
    await check('모바일·태블릿 너비와 긴 이름·역할 표시, 입력창 조작',async () => {
      for(const width of [320,390,900]){
        await page.setViewportSize({width,height:900});
        for(const file of ['index.html','members.html']){
          await page.goto(base+'/'+file);
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${file} ${width}`);
        }
        await page.locator('#add-member').click();
        const rect=await page.locator('#member-dialog').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width);
        await page.keyboard.press('Escape');
      }
      await page.setViewportSize({width:390,height:844});
      await page.screenshot({path:path.join(screenshots,'05_팀원관리_모바일.png'),fullPage:true});
      await page.evaluate(()=>TeamStore.updateMember('member-a',{name:'가'.repeat(30),role:'역할'.repeat(40)}));await page.reload();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    });
    await check('팀원 없는 상태 안내와 손상 데이터 보존',async () => {
      const emptyContext=await browser.newContext();const p=await emptyContext.newPage();
      await p.goto(base+'/members.html');await p.evaluate(()=>TeamStore.getMembers().data.forEach(m=>TeamStore.deleteMember(m.id)));await p.reload();
      assert.equal(await p.locator('#members-empty').isVisible(),true);
      assert.equal(await p.locator('#member-count').textContent(),'0명');
      await p.evaluate(k=>localStorage.setItem(k,'{broken'),key);await p.reload();
      assert.equal(await p.locator('#add-member').isDisabled(),true);
      assert.equal(await p.locator('#members-message').isVisible(),true);
      assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),'{broken');
      await p.goto(base+'/index.html');assert.equal(await p.locator('#metric-total').textContent(),'—');
      await emptyContext.close();
    });
    assert.deepEqual(errors,[]);console.log(`검증 ${checks}개 통과 · 화면 캡처 ${screenshots}`);
  }catch(error){console.error(error);process.exitCode=1;}
  finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})();
