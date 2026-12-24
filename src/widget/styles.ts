export const css = `
:host{all:initial;--ink:#071c21;--deep:#0b2328;--teal:#2d6e7e;font-family:inherit;color-scheme:light}
*{box-sizing:border-box;min-width:0}
[hidden]{display:none!important}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2.5px solid var(--focus);outline-offset:2px}
.wrap{--sheet:#fff;--text:#071c21;--soft:#4c6469;--bubble:#eef3f1;--line:#d5dfdc;--mine:color-mix(in oklab,var(--c) 34%,#0d2a31);--mineink:#fff;--field:#f3f7f5;--focus:color-mix(in oklab,var(--c) 45%,#0b2f38);--rim:rgba(7,28,33,.1);
 position:fixed;z-index:2147483000;inset:auto;right:20px;bottom:20px;font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",var(--font,system-ui),system-ui,"Noto Sans Bengali",sans-serif;font-size:15px;line-height:1.5;color:var(--text)}
.wrap.dark{color-scheme:dark;--sheet:#0a2228;--text:#eaf4f1;--soft:#9fbabf;--bubble:#12343c;--line:#234a53;--mine:color-mix(in oklab,var(--c) 30%,#14353d);--mineink:#fff;--field:#0f2c33;--focus:color-mix(in oklab,var(--c) 66%,#fff);--rim:#2a525b}
.launch{position:relative;display:grid;place-items:center;width:64px;height:64px;border-radius:24px 24px 6px 24px;background:var(--deep);box-shadow:0 0 0 1px rgba(255,255,255,.12),0 10px 28px rgba(7,28,33,.32);transition:transform .18s}
.launch:hover{transform:translateY(-2px)}.launch:active{transform:scale(.96)}
.launch .face{width:46px;height:48px}
.dot{position:absolute;top:-3px;left:-3px;width:16px;height:16px;border-radius:50%;background:#ff5d3b;border:3px solid #fff}
.face{display:block;width:100%;height:100%;overflow:visible}
.eyes{transform:translate(var(--ex,0px),var(--ey,0px));transition:transform .12s linear}
.eyes rect{transform-box:fill-box;transform-origin:center;animation:blink 5.2s infinite}
@keyframes blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.12)}}
.panel{position:absolute;right:0;bottom:0;display:flex;flex-direction:column;width:400px;height:min(690px,calc(100dvh - 40px));border-radius:30px 30px 10px 30px;overflow:hidden;background:var(--sheet);box-shadow:0 0 0 1px var(--rim),0 28px 80px rgba(7,28,33,.34);transform-origin:100% 100%;animation:rise .3s cubic-bezier(.2,.9,.3,1.08)}
@keyframes rise{from{opacity:0;transform:scale(.86) translateY(20px)}}
.hat{position:relative;flex:none;padding-bottom:22px;background:var(--c);color:var(--on);--focus:var(--on)}
.top{display:flex;align-items:center;gap:10px;padding:14px 10px 8px 16px}
.pic{flex:none;display:grid;place-items:center;border-radius:50%;background:var(--deep);width:40px;height:40px}
.pic .face{width:74%;height:74%;transform:translate(1px,-1px)}
.dark .sheet .pic:not(.human){background:#143c46}.who{flex:1;line-height:1.25}.who b{display:block;font-size:16.5px;font-weight:720;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.who span{font-size:13px;opacity:.8}
.tool{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;transition:background .15s}.tool:hover{background:color-mix(in srgb,currentColor 12%,transparent)}
.hello{display:grid;grid-template-rows:1fr;transition:grid-template-rows .42s cubic-bezier(.3,.9,.3,1)}.hello>div{overflow:hidden;visibility:visible;transition:visibility .42s}.talking .hello{grid-template-rows:0fr}.talking .hello>div{visibility:hidden}
.hello .rich{padding:12px 22px 0;font-size:24px;font-weight:680;line-height:1.24;letter-spacing:-.022em;text-wrap:pretty;overflow-wrap:anywhere}.hello.long .rich{font-size:18px;line-height:1.35;letter-spacing:-.012em;font-weight:620}
.crew{display:flex;justify-content:flex-end;align-items:flex-end;gap:4px;height:58px;margin-top:10px;padding-right:22px}.crew>span{flex:none;width:54px;height:56px;margin-bottom:-14px;animation:peek .6s cubic-bezier(.2,1.5,.4,1) backwards .16s}.crew>span:nth-child(2){width:46px;height:48px;animation-delay:.26s}.crew>span:nth-child(3){width:40px;height:42px;animation-delay:.36s}
@keyframes peek{from{transform:translateY(60px)}}
.sheet{position:relative;flex:1;display:flex;flex-direction:column;margin-top:-22px;background:var(--sheet);border-radius:24px 24px 0 0;overflow:hidden}
.log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:20px 18px 10px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.m{display:flex;flex-direction:column;align-items:flex-start;gap:6px;max-width:100%}.m+.m:not(.mine):not(:has(.from)){margin-top:-2px}
.from{display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13.5px;font-weight:700}.from .pic,.think .pic{width:28px;height:28px}
.b{max-width:100%;overflow-wrap:anywhere}
.mine{align-items:flex-end}.mine .b,.human .b{max-width:86%;padding:10px 15px;border-radius:20px}.mine .b{background:var(--mine);color:var(--mineink);border-bottom-right-radius:6px}
.human .b{background:color-mix(in oklab,#ffc83d 24%,var(--sheet));border-top-left-radius:6px}
.new{animation:in .28s cubic-bezier(.2,.9,.3,1)}@keyframes in{from{opacity:0;transform:translateY(10px)}}
.rich p,.rich ul,.rich ol,.rich pre,.rich blockquote{margin:0}.rich>*+*{margin-top:9px}.rich p{white-space:pre-line}.rich .head{font-weight:720}.rich ul,.rich ol{padding-left:21px}.rich li+li{margin-top:4px}.rich ol li::marker{font-weight:700}.rich blockquote{padding:9px 13px;border-radius:14px;background:var(--bubble)}
.rich a{color:inherit;font-weight:600;text-underline-offset:2px}.rich code{font-size:.92em;background:color-mix(in srgb,currentColor 10%,transparent);padding:1px 5px;border-radius:5px}.rich pre{white-space:pre-wrap;font-size:13px}
.line{align-self:center;text-align:center;font-size:13px;color:var(--soft);padding:4px 10px}
.after{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
.src{display:flex;flex-wrap:wrap;gap:5px;align-items:center;flex-basis:100%;font-size:13px;color:var(--soft)}.src svg{width:15px;height:15px}.src>*{padding:4px 10px;border-radius:10px;background:var(--bubble);color:var(--text);text-decoration:none;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.src a:hover{text-decoration:underline;text-underline-offset:2px}.src>.mark{padding:0;background:none;color:var(--soft);display:grid}
.chip{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:6px 15px;border-radius:19px;border:1.5px solid var(--line);background:var(--sheet);font-weight:600;font-size:14px;text-align:left}
.chip:hover{border-color:var(--focus)}
.chip svg{display:block;width:16px;height:16px}.chip.main{background:var(--c);color:var(--on);border-color:transparent}
.quick{display:grid;margin:2px -4px 0}.quick h2{margin:0;padding:2px 4px 8px;font-size:13.5px;font-weight:650;color:var(--soft)}.quick button{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:54px;padding:10px 6px 10px 4px;border-top:1px solid var(--line);font-size:16px;font-weight:620;text-align:left;transition:padding .2s}.quick button:hover{padding-left:12px}.quick button span{flex:none;color:var(--soft);transition:transform .2s}.quick button:hover span{transform:translateX(3px)}.quick svg{display:block}
.pin{display:inline-flex;align-items:center;gap:6px;font-size:13px;opacity:.86;margin-bottom:3px}.pin svg{width:14px;height:14px}
form.ask{display:grid;gap:12px;padding:16px;border-radius:22px;background:var(--bubble)}
form.ask label{display:grid;gap:4px;font-size:14px;font-weight:600}
form.ask input,form.ask textarea{width:100%;padding:10px 13px;border-radius:13px;border:1.5px solid var(--line);background:var(--sheet);font-size:16px;font-weight:400}
form.ask .chip.main{min-height:46px;justify-content:center;border-radius:23px}form.ask textarea{min-height:70px;resize:vertical}
.err{color:#c23616;font-size:14px;align-self:center;text-align:center}.dark .err{color:#ff9d85}
.think{display:flex;align-items:center;gap:8px;color:var(--soft);font-size:14px}.think .eyes{animation:look 1.5s infinite ease-in-out}
@keyframes look{0%,100%{transform:translate(-1.6px,0)}50%{transform:translate(2.6px,-1px)}}
.bar{position:relative;display:flex;flex-direction:column;margin:6px 12px 0;padding:5px;border-radius:26px 26px 12px 26px;background:var(--field);border:1.5px solid var(--line);transition:border-color .15s}
.bar:focus-within{border-color:var(--focus)}
.bar textarea{width:100%;resize:none;border:0;outline:0;background:none;padding:9px 12px 5px;font-size:16px;line-height:1.4;max-height:140px;height:40px}
.bar textarea::placeholder{color:var(--soft);opacity:1}
.tools{display:flex;align-items:center;gap:1px}.tools .gap{flex:1}.bar .tool{color:var(--soft);width:40px;height:40px}.bar .tool:hover{color:var(--text)}
.go{display:grid;place-items:center;width:42px;height:40px;border-radius:20px 20px 7px 20px;background:var(--c);color:var(--on);flex:none;transition:transform .14s,background .2s,color .2s}.go:disabled{background:none;color:var(--soft);cursor:default}.go.mic{background:color-mix(in srgb,var(--text) 9%,transparent);color:var(--text)}.go.mic:hover{background:var(--c);color:var(--on)}
.tray{display:grid;gap:5px;max-height:172px;overflow-y:auto;padding:3px 3px 0}.going{display:flex;align-items:center;gap:10px;padding:6px 4px 6px 6px;border-radius:18px 18px 8px 18px;background:var(--sheet);animation:in .24s cubic-bezier(.2,.9,.3,1)}.going>img,.going>span:first-child{flex:none;width:42px;height:42px;border-radius:13px;object-fit:cover}.going>span:first-child{display:grid;place-items:center;background:var(--bubble);color:var(--soft)}
.going span:nth-child(2){flex:1}.going b,.going i{display:block;font-size:14px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.going b{font-weight:650}.going i{font-style:normal;font-size:13px;color:var(--soft)}.going.bad i{white-space:normal;color:#b3300f}.dark .going.bad i{color:#ff9d85}.going.bad b{text-decoration:line-through;text-decoration-thickness:1px}.going button{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;color:var(--soft)}.going button svg{width:17px;height:17px}.going button:hover{background:var(--bubble);color:var(--text)}
.going.going:not(.bad) i::before{content:"";display:inline-block;width:7px;height:7px;margin-right:6px;border-radius:50%;background:#2f9e6b;vertical-align:1px}.going.going:not(.ready):not(.bad) i::before{background:var(--c);animation:live 1s infinite}
.oops{margin:3px 4px 5px;padding:9px 13px;border-radius:17px 17px 6px 17px;background:color-mix(in srgb,#d4461c 13%,transparent);font-size:14px;line-height:1.4}.speaking .oops,.speaking textarea,.speaking .tools,.speaking .tray{display:none}.talkbar{display:flex;align-items:center;gap:8px;height:48px}.talkbar b{min-width:40px;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums}.talkbar .live{margin:0 0 0 2px;flex:none}.wave{flex:1;display:flex;align-items:center;justify-content:flex-end;gap:2px;height:30px;overflow:hidden;font-size:14px;color:var(--soft)}.wave s{flex:none;width:3px;min-height:3px;border-radius:2px;background:var(--text);opacity:.62;text-decoration:none}
.drop{position:absolute;inset:10px;z-index:3;display:grid;place-content:center;justify-items:center;gap:8px;border-radius:20px;border:2px dashed var(--focus);background:color-mix(in srgb,var(--sheet) 94%,transparent);font-size:17px;font-weight:650;opacity:0;pointer-events:none;transition:opacity .16s}.over .drop{opacity:1}
.afile{max-width:100%}.rich+.afile,.afile+.afile{margin-top:8px}.b:has(>.afile .pictured):not(:has(.rich)){padding:5px}.pictured{display:block;width:min(250px,100%);max-height:320px;border-radius:15px;overflow:hidden;background:color-mix(in srgb,currentColor 12%,transparent)}.pictured img{display:block;width:100%;height:100%;object-fit:cover}.pictured:hover img{opacity:.92}
.filed{display:flex;align-items:center;gap:10px;width:min(260px,100%);padding:4px 2px;text-align:left}.filed>span{flex:none}.filed>span:nth-child(2){flex:1}.filed b,.filed i{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.filed b{font-weight:650}.filed i{font-style:normal;font-size:13px;opacity:.78}.filed:hover b{text-decoration:underline;text-underline-offset:3px}.filed svg{display:block}
.voice{display:flex;align-items:center;gap:10px;width:228px;max-width:100%}.voice button{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--c);color:var(--on)}.voice svg{display:block}.bars{flex:1;display:flex;align-items:center;gap:2px;height:28px;overflow:hidden}.bars s{flex:1;min-width:2px;border-radius:2px;background:currentColor;opacity:.34;transition:opacity .12s}.bars .on{opacity:1}.voice i{font-style:normal;font-size:13px;font-variant-numeric:tabular-nums}.heard{margin:8px 0 0;font-size:14px;opacity:.86}
.large{position:fixed;inset:0;z-index:2147483002;display:grid;place-items:center;padding:24px;background:rgba(4,20,24,.86);animation:in .2s}.large img{max-width:100%;max-height:calc(100dvh - 48px);border-radius:14px;object-fit:contain}.large button{position:absolute;top:18px;right:18px;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#071c21;color:#fff}
.cut{position:fixed;inset:0;z-index:2147483002;display:grid;grid-template-rows:minmax(0,1fr) auto;gap:14px;padding:18px;background:rgba(4,20,24,.9);font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;font-size:15px;color:#fff;--focus:#fff}.stage{position:relative;place-self:center;max-width:100%;max-height:100%;overflow:hidden;border-radius:12px;cursor:crosshair;touch-action:none;user-select:none}.stage canvas{display:block;max-width:calc(100vw - 36px);max-height:calc(100dvh - 104px)}.hole{position:absolute;border-radius:6px;outline:2.5px solid #fff;box-shadow:0 0 0 9999px rgba(4,20,24,.62)}
.cutbar{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px}.cutbar span{margin-right:10px;font-weight:600}.cutbar button{min-height:42px;padding:0 18px;border-radius:21px;background:#fff;color:#071c21;font-weight:650}.cutbar .quiet{background:none;color:#fff}.cutbar .quiet:hover{background:rgba(255,255,255,.14)}
.held{display:flex;align-items:center;gap:6px;margin:6px 16px -2px;font-size:14px;color:var(--soft)}.held b{color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.held svg{width:16px;height:16px;flex:none}
.headpic{flex:none;perspective:300px}.pic.human,.is.human{display:grid;place-items:center;overflow:hidden;border-radius:50% 50% 14% 50%;font-weight:750;font-size:15px;line-height:1}.pic.human img,.is.human img{display:block;width:100%;height:100%;object-fit:cover}.from .pic.human,.think .pic.human{font-size:11px}.pic.human svg{width:62%;height:62%}
.launch .is.human{width:52px;height:52px;font-size:19px}.launch:has(.is.human){background:var(--sheet)}
.turn{animation:turn .62s cubic-bezier(.3,1.3,.5,1)}@keyframes turn{from{transform:rotateY(-180deg) scale(.7)}55%{transform:rotateY(12deg) scale(1.08)}to{transform:none}}
.line.came{display:flex;align-items:center;gap:10px;padding:6px 17px 6px 7px;border-radius:26px 26px 9px 26px;background:var(--bubble);color:var(--text);font-weight:600}.line.came .pic{width:42px;height:42px;flex:none;font-size:15px}.line.came>span{text-align:left;line-height:1.3}.line small,.from small,.stub small{display:block;font-size:12.5px;font-weight:500;line-height:1.35;color:var(--soft)}.from:has(small) .pic{width:36px;height:36px;font-size:13px}.stub small{overflow:hidden;text-overflow:ellipsis}.line.came.new{animation:came .5s cubic-bezier(.2,1.5,.4,1)}@keyframes came{from{opacity:0;transform:scale(.7)}}
.stub{--hole:7px;display:flex;align-items:center;gap:10px;margin:14px 14px 0;padding:9px 16px;font-size:13.5px;background:var(--bubble);border-radius:12px;-webkit-mask:radial-gradient(circle var(--hole) at 62px 0,#0000 98%,#000) top/100% 51% no-repeat,radial-gradient(circle var(--hole) at 62px 100%,#0000 98%,#000) bottom/100% 51% no-repeat;mask:radial-gradient(circle var(--hole) at 62px 0,#0000 98%,#000) top/100% 51% no-repeat,radial-gradient(circle var(--hole) at 62px 100%,#0000 98%,#000) bottom/100% 51% no-repeat;animation:rise .34s cubic-bezier(.2,.9,.3,1.1)}
.stub b{flex:none;width:36px;font-size:15px;font-weight:750;font-variant-numeric:tabular-nums}.stub span{flex:1;padding-left:14px;border-left:2px dashed var(--line);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--soft)}.stub i{flex:none;font-style:normal;font-weight:650}
.ticket .tname{font-size:16px;font-weight:700}.dots{display:inline-flex;gap:3px}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;animation:hop 1.1s infinite ease-in-out}.dots i:nth-child(2){animation-delay:.14s}.dots i:nth-child(3){animation-delay:.28s}@keyframes hop{30%{transform:translateY(-4px)}60%{transform:none}}
.chip{transition:transform .14s,border-color .14s}.chip:active,.tool:active,.go:active{transform:scale(.95)}
.foot{display:flex;align-items:center;justify-content:center;gap:5px;align-self:center;margin:4px 0 6px;padding:3px 10px;border-radius:10px;font-size:12.5px;color:var(--soft);text-decoration:none}.foot b{font-weight:720;color:var(--text)}.foot span{width:15px;height:16px}.foot:hover b{text-decoration:underline;text-underline-offset:2px}
.tip{position:absolute;right:0;bottom:76px;width:min(280px,calc(100vw - 28px));padding:14px 15px 12px;border-radius:18px 18px 5px 18px;background:var(--sheet);color:var(--text);box-shadow:0 0 0 1px rgba(7,28,33,.1),0 14px 40px rgba(7,28,33,.26);animation:rise .28s cubic-bezier(.2,.9,.3,1.1);transform-origin:100% 100%}
.tip p{margin:0 0 10px}.tip .row{display:flex;gap:6px}
.held .chip{flex:none;min-height:32px;padding:3px 11px;font-size:13px}
.rec{position:fixed;z-index:2147483002;left:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;width:min(340px,calc(100vw - 32px));max-height:min(560px,calc(100dvh - 32px));padding:15px 16px 11px;border-radius:20px;background:#071c21;color:#eaf4f1;box-shadow:0 0 0 1px #2d6e7e,0 18px 50px rgba(7,28,33,.45);font:400 15px/1.45 "Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;color-scheme:dark;--focus:#c6de41}
.rec p,.rec ol{margin:0}.rec .soft{color:#9fbabf;font-size:14px}.rec .err{color:#ff9d85;text-align:left}
.rec ol{flex:1;overflow-y:auto;padding-left:22px;scrollbar-width:thin}.rec li{padding:3px 0;overflow-wrap:anywhere}.rec li textarea{display:block;width:100%;margin:4px 0 6px;padding:8px 10px;border:1.5px solid #2d6e7e;border-radius:11px;background:#123239;resize:vertical;font-size:16px}
.rec .row{display:flex;flex-wrap:wrap;align-items:center;gap:4px}.rec .count{color:inherit}
.rec button{min-height:38px;padding:0 12px;border-radius:12px;font-weight:600;font-size:14px}.rec button:hover{background:#1d4c58}.rec .main,.rec .main:hover{background:#c6de41;color:#071c21}
.live{display:inline-block;width:10px;height:10px;margin-right:8px;border-radius:50%;background:#ff5d3b;animation:live 1.4s infinite}@keyframes live{50%{opacity:.35}}

.guide{position:fixed;inset:0;z-index:2147483001;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:visible;background:none;pointer-events:none;--side:5px;font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;font-size:15px;line-height:1.45;color:#071c21;--focus:#2d6e7e}
.edge{position:fixed;inset:var(--side);border-radius:13px;box-shadow:0 0 0 90px var(--c);animation:edge .4s cubic-bezier(.3,1.1,.4,1)}.edge::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(7,28,33,.3),inset 0 0 20px color-mix(in srgb,var(--c) 26%,transparent);animation:breathe 3.4s ease-in-out infinite}
@keyframes edge{from{inset:-24px;border-radius:0}}@keyframes breathe{50%{opacity:.45}}
.lead{--ear:14px;position:fixed;left:50%;top:calc(var(--side) - 1px);display:flex;align-items:center;gap:9px;max-width:calc(100vw - 56px);height:42px;padding:0 6px 0 12px;border-radius:0 0 21px 21px;background:var(--c);color:var(--on);font-size:15px;white-space:nowrap;pointer-events:auto;transform:translate(-50%,0);transition:top .4s cubic-bezier(.3,1.2,.5,1),border-radius .3s;animation:drop .45s cubic-bezier(.2,1.2,.4,1)}
.lead::before,.lead::after{content:"";position:absolute;top:0;width:var(--ear);height:var(--ear);background:radial-gradient(circle at var(--at),#0000 calc(var(--ear) - .6px),var(--c) var(--ear))}.lead::before{right:calc(100% - .5px);--at:0 100%}.lead::after{left:calc(100% - .5px);--at:100% 100%}
.lead.low{top:calc(100% - var(--side) - 41px);border-radius:21px 21px 0 0}.low.lead::before,.low.lead::after{top:auto;bottom:0}.low.lead::before{--at:0 0}.low.lead::after{--at:100% 0}@keyframes drop{from{transform:translate(-50%,-120%)}}
.lead .pic{width:26px;height:26px;padding:4px;border-radius:50%;background:#0b2328}.lead b{overflow:hidden;text-overflow:ellipsis}.steps{display:flex;gap:4px}.steps i{width:7px;height:7px;border-radius:4px;background:currentColor;opacity:.3;transition:width .3s,opacity .3s}.steps .was{opacity:.65}.steps .now{width:18px;opacity:1}
.lead button{min-height:32px;padding:0 13px;border-radius:16px;background:#071c21;color:#fff;font-weight:650;font-size:14px}.lead button:hover{background:#12343c}
.cursor,.ring,.note{position:fixed;left:0;top:0;will-change:transform}
.cursor{display:flex;filter:drop-shadow(0 0 1px #071c21) drop-shadow(0 0 1px #071c21) drop-shadow(0 4px 8px rgba(7,28,33,.3))}
.cursor svg{display:block}
.tag{margin:22px 0 0 -6px;height:26px;padding:0 10px;border-radius:4px 13px 13px 13px;background:var(--c);color:var(--on);font-weight:700;font-size:13px;line-height:26px;white-space:nowrap}
.ring{border:3px solid var(--c);box-shadow:0 0 0 2px rgba(7,28,33,.55),inset 0 0 0 1px rgba(7,28,33,.35);opacity:0}
.ring.in{opacity:1;animation:land .42s cubic-bezier(.2,1.4,.4,1)}
@keyframes land{from{opacity:0;outline:0 solid var(--c);outline-offset:14px}60%{outline:4px solid var(--c);outline-offset:4px}to{outline:0 solid transparent;outline-offset:0}}
.note{width:min(300px,calc(100vw - 24px));padding:13px 14px 9px;border-radius:5px 18px 18px 18px;background:#fff;box-shadow:0 0 0 1px rgba(7,28,33,.1),0 14px 40px rgba(7,28,33,.26);visibility:hidden}
.note.in{visibility:visible;pointer-events:auto}
.note p{margin:0 0 8px;overflow-wrap:anywhere}
.note .row{display:flex;align-items:center;gap:4px}.count{flex:1;font-size:13px;color:#4c6469}
.note button{min-height:36px;padding:0 12px;border-radius:11px;font-weight:600;font-size:14px}.note button:hover{background:#eef3f1}
.note .main,.note .main:hover{background:#071c21;color:#fff}.note .x{padding:0 6px;color:#4c6469}
.aim{position:fixed;inset:0;z-index:2147483001;cursor:crosshair;font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;font-size:15px}
.aim .ring{opacity:1;border-radius:10px}
.hint{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);padding:11px 18px;border-radius:14px;background:#071c21;color:#fff;font-weight:600;box-shadow:0 10px 30px rgba(7,28,33,.35);max-width:calc(100vw - 32px)}
@media(max-width:520px){.wrap{right:14px;bottom:14px}.wrap.open{right:0;bottom:0;left:0}.panel{position:static;width:100%;height:min(90dvh,740px);border-radius:28px 28px 0 0}}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
`;
