(function(){
  // 計測（GA4 の gtag が読み込まれているときだけ送る）
  function track(name, params){
    if(typeof window.gtag==="function") window.gtag("event", name, params||{});
  }
  document.querySelectorAll('a[href="#request"]').forEach(function(a){
    a.addEventListener("click",function(){ track("cta_click",{cta_text:a.textContent.trim()}); });
  });

  // どこまで読まれているかの計測（GA4）。個人を特定する情報は送らない
  // ・section_view：各セクションが画面に入ったら1回だけ。どのセクションで読むのをやめたかが分かる
  // ・scroll_depth：ページ全体の25/50/75/100%到達
  // 番号は並び順。06（サービス）は2026-12-09に削除したので欠番のままにして、
  // 過去のデータと番号がずれないようにしている
  var SECTION_NAMES = {
    pain:"01 課題", why:"02 なぜ今", about:"03 提案", approach:"04 基本ストーリー",
    skills:"05 Skill", exec:"07 導入のご判断",
    request:"08 資料請求", faq:"09 よくあるご質問"
  };
  if(window.IntersectionObserver){
    var seen={};
    var io=new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        var id=e.target.id;
        if(!e.isIntersecting || seen[id]) return;
        seen[id]=1;
        io.unobserve(e.target);
        track("section_view",{section_id:id, section_name:SECTION_NAMES[id]||id});
      });
    // 画面の上から6割の位置まで来たら「読んだ」とみなす（通り過ぎただけでは数えない）
    },{threshold:0, rootMargin:"0px 0px -40% 0px"});
    document.querySelectorAll("main section[id]").forEach(function(s){ io.observe(s); });
  }
  // 追従CTA：ヒーローを過ぎたら出し、資料請求セクションが見えたら引っ込める
  // （資料請求まで到達するのが全体の3割ほどだったため、途中でも請求できるようにする）
  var sticky=document.getElementById("stickyCta");
  if(sticky){
    var hero=document.querySelector(".hero"), request=document.getElementById("request");
    // 位置は先に測っておく。スクロール中は scrollY を読むだけにして、毎回の再計算を避ける
    var heroBottom=0, reqTop=Infinity;
    function measureSticky(){
      var y=window.scrollY||document.documentElement.scrollTop||0;
      heroBottom = hero ? hero.getBoundingClientRect().bottom+y : 0;
      reqTop = request ? request.getBoundingClientRect().top+y : Infinity;
    }
    function syncSticky(){
      var y=window.scrollY||document.documentElement.scrollTop||0;
      var show = y>heroBottom && (y+window.innerHeight)<reqTop;
      if(show){
        if(sticky.hidden){
          sticky.hidden=false;
          void sticky.offsetWidth;   // 表示に切り替えた直後にアニメーションさせるための再計算
        }
        sticky.classList.add("is-in");
      }else{
        sticky.classList.remove("is-in");
      }
    }
    sticky.addEventListener("transitionend",function(){
      if(!sticky.classList.contains("is-in")) sticky.hidden=true;
    });
    window.addEventListener("scroll",syncSticky,{passive:true});
    window.addEventListener("resize",function(){ measureSticky(); syncSticky(); });
    window.addEventListener("load",function(){ measureSticky(); syncSticky(); });
    measureSticky();
    syncSticky();
  }

  var depthHit={}, depthTimer=null;
  function checkDepth(){
    var d=document.documentElement;
    var total=d.scrollHeight-window.innerHeight;
    if(total<=0) return;
    var pct=(d.scrollTop||document.body.scrollTop)/total*100;
    [25,50,75,100].forEach(function(m){
      if(!depthHit[m] && pct>=m-0.5){ depthHit[m]=1; track("scroll_depth",{percent:m}); }
    });
  }
  window.addEventListener("scroll",function(){
    if(depthTimer) return;
    depthTimer=setTimeout(function(){ depthTimer=null; checkDepth(); },300);
  },{passive:true});
  checkDepth();

  // 資料請求フォーム（Formspree へ送信。docaninc.com のお問い合わせと同じ仕組み）
  var f=document.getElementById("request-form"), msg=document.getElementById("request-msg");
  var submitBtn=f.querySelector('button[type="submit"]');
  function isEmpty(i){ return i.type==="checkbox" ? !i.checked : !i.value.trim(); }
  function show(text, isError){
    msg.hidden=false;
    msg.classList.toggle("is-error", !!isError);
    msg.textContent=text;
  }
  f.querySelectorAll("input, textarea, select").forEach(function(i){
    i.addEventListener(i.type==="checkbox" ? "change" : "input", function(){
      if(!isEmpty(i)) i.removeAttribute("aria-invalid");
    });
  });

  // ご希望の内容に応じて、追加の項目・案内文・ボタンの文言を切り替える
  // （資料請求の1つだけだと、資料請求欄まで来た人の多くが入力に進まなかったため）
  var wants=[].slice.call(f.querySelectorAll('input[name="want"]'));
  var ease=document.getElementById("form-ease");
  if(wants.length && ease){
    var conds=[].slice.call(f.querySelectorAll(".cond"));
    var WANT={
      "サービス資料":["必須のご入力は3項目（会社名・お名前・会社のメールアドレス）です。2営業日以内に、担当者より資料をメールでお送りします。","資料を請求する"],
      "PR企画案（無料）":["必須のご入力は5項目です。与件を確認のうえ、1営業日でPR企画案をお送りします。","企画案を依頼する"],
      "30分オンライン相談":["必須のご入力は3項目（会社名・お名前・会社のメールアドレス）です。担当者より、日程のご連絡を差し上げます。","相談を申し込む"]
    };
    function syncWant(){
      var picked=(f.querySelector('input[name="want"]:checked')||{}).value;
      conds.forEach(function(c){
        var on=(c.dataset.for===picked);
        c.hidden=!on;
        // 隠している項目は必須から外す（外さないと送信できなくなる）
        c.querySelectorAll("input, textarea, select").forEach(function(i){
          if(i.dataset.optional==="1") return;
          if(on){ i.setAttribute("required",""); }
          else { i.removeAttribute("required"); i.removeAttribute("aria-invalid"); }
        });
      });
      var t=WANT[picked];
      if(t){ ease.textContent=t[0]; submitBtn.textContent=t[1]; }
    }
    wants.forEach(function(r){
      r.addEventListener("change", function(){
        syncWant();
        // 送信まで至らなくても、どの入口に関心が向いたかを見られるようにする
        track("contact_option_select",{contact_option:r.value});
      });
    });
    syncWant();   // 初期表示。既定の選択なので計測しない

    // 「無料でつくる」など、入口を指定したボタンから来た人は、その入口を選んだ状態にする
    document.querySelectorAll("a[data-want]").forEach(function(a){
      a.addEventListener("click", function(){
        var r=f.querySelector('input[name="want"][value="'+a.dataset.want+'"]');
        if(r && !r.checked){
          r.checked=true;
          syncWant();
          track("contact_option_select",{contact_option:r.value});
        }
      });
    });
  }
  f.addEventListener("submit",function(e){
    e.preventDefault();
    var req=[].slice.call(f.querySelectorAll("[required]"));
    req.forEach(function(i){ i.removeAttribute("aria-invalid"); });
    var miss=req.filter(isEmpty);
    var em=document.getElementById("f-email");
    if(miss.length){
      miss.forEach(function(i){ i.setAttribute("aria-invalid","true"); });
      show("未入力の必須項目があります："+miss.map(function(i){return i.dataset.label;}).join("、"), true);
      miss[0].focus(); return;
    }
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em.value)){
      em.setAttribute("aria-invalid","true");
      show("メールアドレスの形式を確認してください。", true); em.focus(); return;
    }

    submitBtn.disabled=true;
    show("送信しています…");
    fetch(f.action,{method:"POST",body:new FormData(f),headers:{Accept:"application/json"}})
      .then(function(res){
        if(res.ok) return;
        return res.json().catch(function(){return {};}).then(function(data){
          var detail=(data.errors||[]).map(function(x){return x.message;}).filter(Boolean).join(" / ");
          throw new Error(detail || ("HTTP "+res.status));
        });
      })
      .then(function(){
        // どの入口（資料／PR企画案／30分相談）から申し込まれたかを一緒に送る
        var picked=(f.querySelector('input[name="want"]:checked')||{}).value;
        var params={form_id:"request-form"};
        if(picked) params.contact_option=picked;
        track("generate_lead",params);
        f.reset();
        show("お申し込みありがとうございます。内容を確認のうえ、ご入力いただいたメールアドレス宛に担当者より資料をお送りします。");
        msg.setAttribute("tabindex","-1"); msg.focus();
      })
      .catch(function(err){
        show("送信できませんでした（"+err.message+"）。通信環境をご確認のうえ、もう一度お試しください。解決しない場合は info@docaninc.com までご連絡ください。", true);
      })
      .then(function(){ submitBtn.disabled=false; });
  });

  // Wave canvas — ripple contour lines (波及)
  // キービジュアルを置いた場合は canvas がないので、ここから先は動かさない
  var hero=document.querySelector(".hero"), cv=document.getElementById("wave");
  if(!cv || !hero) return;
  var ctx=cv.getContext("2d");
  var reduceMq=window.matchMedia("(prefers-reduced-motion: reduce)");
  var darkMq=window.matchMedia("(prefers-color-scheme: dark)");
  var w,h,dpr,t=0,col,raf=0,visible=true;
  function readColor(){ col=getComputedStyle(document.documentElement).getPropertyValue("--wave").trim()||"#2C6A80"; }
  function size(){dpr=Math.min(window.devicePixelRatio||1,2);w=cv.clientWidth;h=cv.clientHeight;cv.width=w*dpr;cv.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);}
  function draw(){
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle=col;
    var lines=22, x0=w*0.35;
    for(var i=0;i<lines;i++){
      var base=h*0.18+i*(h*0.8/lines);
      ctx.globalAlpha=0.05+0.16*(i/lines);
      ctx.lineWidth=1;
      ctx.beginPath();
      for(var x=x0;x<=w+10;x+=8){
        var k=(x-x0)/(w-x0);
        var y=base+Math.sin(x*0.006+t+i*0.35)*18*k+Math.sin(x*0.013-t*0.7+i*0.2)*9*k;
        if(x===x0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function loop(){t+=0.004;draw();raf=requestAnimationFrame(loop);}
  // 画面外・タブ非表示・動きを減らす設定のときは止める
  function update(){
    var run=visible && !document.hidden && !reduceMq.matches;
    if(run && !raf) raf=requestAnimationFrame(loop);
    if(!run && raf){ cancelAnimationFrame(raf); raf=0; }
  }
  readColor();size();draw();
  window.addEventListener("resize",function(){size();draw();});
  document.addEventListener("visibilitychange",update);
  function onMq(mq,fn){ mq.addEventListener ? mq.addEventListener("change",fn) : mq.addListener(fn); }
  onMq(reduceMq,update);
  onMq(darkMq,function(){readColor();draw();});
  if("IntersectionObserver" in window){
    new IntersectionObserver(function(entries){ visible=entries[0].isIntersecting; update(); }).observe(hero);
  }
  update();
})();
