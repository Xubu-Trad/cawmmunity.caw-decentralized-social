def capture(page,label):
    fit(page)
    destination = os.getenv("CAW_LANGUAGE_SHOTS")
    if destination and page.context.browser.browser_type.name == "chromium":
        page.screenshot(path=Path(destination)/(label+'-'+str(page.viewport_size['width'])+'.jpg'),
                        type="jpeg", quality=88, caret="initial",full_page=False)


def pick(page, lang):
    before=page.evaluate("()=>[window.calls,window.submissions,window.languageRequests||0]")
    press(page,'language-'+lang)
    expect(page.locator('html')).to_have_attribute('lang',lang)
    expect(page.locator('#language-'+lang)).to_have_attribute('aria-pressed','true')
    assert before==page.evaluate("()=>[window.calls,window.submissions,window.languageRequests||0]")
    fit(page)


def snapshot(page):
    return page.evaluate("""()=>{
      const node=id=>document.getElementById(id);
      return [
        window.operationFingerprint(),
        ['op','name','amount','body','target','recipient','route'].map(id=>node(id).value),
        node('digest').textContent, node('rawReview').textContent,
        ['sign','submit','estimate','cancel','recover'].map(id=>[node(id).hidden,node(id).disabled])
      ];
    }""")


def compare_review(page, op, stage, keep=False):
    prepared=snapshot(page)
    assert re.fullmatch(r'0x[0-9a-f]{64}',prepared[0]),prepared[:1]
    assert prepared[1][0]==op
    raw=prepared[3]
    assert page.locator('#reviewPanel [data-msg="review.failed"]').count()==0,(op,raw)
    pick(page,'ja')
    assert snapshot(page)==prepared
    localized=page.inner_text('#summary')
    assert '署名も送信もしない' not in localized and re.search(r'[ぁ-ん一-龯]',localized),localized
    assert not page.locator('#reviewPanel [data-msg="wallet.incomplete"]').count()
    assert page.inner_text('#digest')==prepared[2]
    # Addresses, hashes, exact decimal quantities, nonce, deadlines and text.
    for value in re.findall(r'0x[0-9a-fA-F]{40,64}|@\w+|\d+(?:\.\d+)?(?: (?:tCAW|Sepolia ETH))?',raw):
        assert value in localized,(op,value,localized)
    if op not in ('claim','fund'):
        assert '許可しません' in localized and '両端を含みます' in localized
        assert '無効になりません' in page.inner_text('#authorizes')
    if op=='publish':
        assert page.locator('#body').input_value() in localized
        assert page.locator('#summary em').count()==0
    if op=='move':
        assert '管理できなくなります' in localized and '合計額には加えません' in localized
        assert '署名しても金額は固定されません' in page.inner_text('#variation')
        assert prepared[1][-2] in localized
        if '49900 tCAW' in raw:assert '未精算の報酬 5000 tCAW を含みます' in localized
    if stage=='gas':assert '今回の見積もり' in page.inner_text('#gas')
    if stage in ('pending','initial') and op in ('move','publish'):
        page.locator('#reviewPanel').evaluate("e=>e.scrollIntoView({block:'start'})")
        capture(page,'ja-'+op+'-'+stage)
    pick(page,'en')
    assert snapshot(page)==prepared
    assert page.locator('#summary').text_content()==raw,(raw,page.locator('#summary').text_content())
    if stage=='pending' and op=='move':
        page.locator('#reviewPanel').evaluate("e=>e.scrollIntoView({block:'start'})")
        capture(page,'en-'+op+'-'+stage)
    if keep:pick(page,'ja')


def public_change(page,expected):
    previous=page.evaluate('window.calls')
    fields=page.evaluate("()=>['trusted','address','balance'].map(id=>document.getElementById(id).value||document.getElementById(id).textContent)")
    pick(page,'ja')
    assert expected in page.locator('body').inner_text(),(expected,page.locator('body').inner_text())
    assert page.locator('#action,#sign,#submit,#recheck').count()==0
    if '依存します' in expected:
        assert fields[0].startswith('0x') and fields[2].split()[0] in page.inner_text('#proof')
        page.locator('#proof').evaluate("el=>el.scrollIntoView({block:'center'})")
        capture(page,'ja-proof')
    pick(page,'en')
    assert previous==page.evaluate('window.calls')
    assert fields==page.evaluate("()=>['trusted','address','balance'].map(id=>document.getElementById(id).value||document.getElementById(id).textContent)")


def initial(page):
    page.add_init_script("""{
      const request=globalThis.fetch.bind(globalThis);
      window.languageRequests=0;
      window.fetch=(...args)=>{++window.languageRequests;return request(...args)};
      window.policy=[];
      addEventListener('securitypolicyviolation',e=>policy.push(e.violatedDirective));
      addEventListener('error',()=>policy.push('client error'));
    }""")
