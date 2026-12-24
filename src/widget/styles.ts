export const css = `
:host{all:initial;--ink:#071c21;--deep:#0b2328;--teal:#2d6e7e;font-family:inherit;color-scheme:light}
*{box-sizing:border-box;min-width:0}
[hidden]{display:none!important}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0;-webkit-tap-highlight-color:transparent}
:focus-visible{outline:2.5px solid var(--focus);outline-offset:2px}
.wrap{--sheet:#fff;--text:#071c21;--soft:#4c6469;--bubble:#eef3f1;--line:#d5dfdc;--mine:#1c4149;--mineink:#fff;--field:#f3f7f5;--focus:#2d6e7e;
 --frame:linear-gradient(180deg,color-mix(in oklab,var(--c) 92%,#fff),color-mix(in oklab,var(--c) 34%,#fff) 78%,color-mix(in oklab,var(--c) 16%,#fff));--onframe:var(--on);
 position:fixed;z-index:2147483000;inset:auto;right:20px;bottom:20px;font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",var(--font,system-ui),system-ui,"Noto Sans Bengali",sans-serif;font-size:15px;line-height:1.5;color:var(--text)}
.wrap.dark{color-scheme:dark;--sheet:#071c21;--text:#eaf4f1;--soft:#9fbabf;--bubble:#1d4c58;--line:#234a53;--mine:color-mix(in oklab,var(--c) 88%,#fff);--mineink:var(--on);--field:#123239;--focus:var(--c);
 --frame:linear-gradient(180deg,color-mix(in oklab,var(--c) 14%,#2d6e7e),#143f49 62%,#081d23);--onframe:#fff}
.launch{position:relative;display:grid;place-items:center;width:64px;height:64px;border-radius:24px 24px 6px 24px;background:var(--deep);box-shadow:0 0 0 1px rgba(255,255,255,.12),0 10px 28px rgba(7,28,33,.32);transition:transform .18s}
.launch:hover{transform:translateY(-2px)}.launch:active{transform:scale(.96)}
.launch .face{width:46px;height:48px}
.dot{position:absolute;top:-3px;left:-3px;width:16px;height:16px;border-radius:50%;background:#ff5d3b;border:3px solid #fff}
.face{display:block;width:100%;height:100%;overflow:visible}
.eyes{transform:translate(var(--ex,0px),var(--ey,0px));transition:transform .12s linear}
.eyes rect{transform-box:fill-box;transform-origin:center;animation:blink 5.2s infinite}
@keyframes blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.12)}}
.panel{position:absolute;right:0;bottom:0;display:flex;flex-direction:column;width:392px;height:min(640px,calc(100dvh - 40px));padding:0 6px 6px;border-radius:26px;background:var(--frame);box-shadow:0 0 0 1px rgba(7,28,33,.08),0 24px 70px rgba(7,28,33,.28);transform-origin:100% 100%;animation:rise .28s cubic-bezier(.2,.9,.3,1.1)}
@keyframes rise{from{opacity:0;transform:scale(.86) translateY(20px)}}
.top{display:flex;align-items:center;gap:11px;padding:12px 8px 11px 10px;color:var(--onframe)}
.pic{flex:none;display:grid;place-items:center;border-radius:50%;background:var(--deep);width:42px;height:42px}
.pic .face{width:74%;height:74%;transform:translate(1px,-1px)}
.who{flex:1;line-height:1.25}.who b{display:block;font-size:17px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.who span{font-size:13px;opacity:.86}
.tool{display:grid;place-items:center;width:38px;height:38px;border-radius:12px}.tool:hover{background:color-mix(in srgb,currentColor 12%,transparent)}
.sheet{flex:1;display:flex;flex-direction:column;background:var(--sheet);border-radius:20px;overflow:hidden}
.log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px 14px 8px;display:flex;flex-direction:column;gap:8px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.m{display:flex;gap:8px;max-width:100%}
.m .pic{width:32px;height:32px;align-self:flex-end}.m .pic.gone{visibility:hidden}
.b{max-width:272px;padding:10px 13px;border-radius:16px 16px 16px 5px;background:var(--bubble);overflow-wrap:anywhere}
.mine{justify-content:flex-end}.mine .b{background:var(--mine);color:var(--mineink);border-radius:16px 16px 5px 16px}
.human .b{background:color-mix(in oklab,#ffc83d 26%,var(--sheet))}
.new{animation:in .24s ease-out}@keyframes in{from{opacity:0;transform:translateY(8px)}}
.rich p,.rich ul,.rich ol,.rich pre{margin:0}.rich>*+*{margin-top:8px}.rich p{white-space:pre-line}.rich .head{font-weight:700}.rich ul,.rich ol{padding-left:20px}.rich li+li{margin-top:3px}
.rich a{color:inherit;font-weight:600;text-underline-offset:2px}.rich code{font-size:.92em;background:color-mix(in srgb,currentColor 10%,transparent);padding:1px 5px;border-radius:5px}.rich pre{white-space:pre-wrap;font-size:13px}
.line{align-self:center;text-align:center;font-size:13px;color:var(--soft);padding:4px 10px}
.after{display:flex;flex-wrap:wrap;gap:6px;margin-left:40px;align-items:center}
.src{font-size:13px;color:var(--soft)}.src a{color:inherit}
.chip{min-height:36px;padding:6px 13px;border-radius:12px;border:1.5px solid var(--line);background:var(--sheet);font-weight:600;font-size:14px;text-align:left}
.chip:hover{border-color:var(--focus)}
.chip.main{background:var(--c);color:var(--on);border-color:transparent}
.quick{display:flex;flex-wrap:wrap;gap:7px;justify-content:flex-end;padding:8px 0 4px;margin-top:auto}
.pin{display:inline-flex;align-items:center;gap:6px;font-size:13px;opacity:.86;margin-bottom:3px}.pin svg{width:14px;height:14px}
form.ask{display:grid;gap:10px;margin-left:40px;padding:14px;border:1.5px solid var(--line);border-radius:16px}
form.ask label{display:grid;gap:4px;font-size:14px;font-weight:600}
form.ask input,form.ask textarea{width:100%;padding:9px 11px;border-radius:10px;border:1.5px solid var(--line);background:var(--field);font-size:16px;font-weight:400}
form.ask .chip.main{min-height:44px;text-align:center}form.ask textarea{min-height:70px;resize:vertical}
.err{color:#c23616;font-size:14px;align-self:center;text-align:center}.dark .err{color:#ff9d85}
.think{display:flex;align-items:center;gap:8px;color:var(--soft);font-size:14px}.think .pic{width:32px;height:32px}.think .eyes{animation:look 1.5s infinite ease-in-out}
@keyframes look{0%,100%{transform:translate(-1.6px,0)}50%{transform:translate(2.6px,-1px)}}
.bar{display:flex;align-items:flex-end;gap:6px;margin:6px;padding:6px;border-radius:18px;background:var(--field);border:1.5px solid var(--line)}
.bar:focus-within{border-color:var(--focus)}
.bar textarea{flex:1;resize:none;border:0;outline:0;background:none;padding:9px 6px;font-size:16px;line-height:1.4;max-height:120px;height:42px}
.bar textarea::placeholder{color:var(--soft);opacity:1}
.bar .tool{color:var(--soft);width:42px;height:42px}
.go{display:grid;place-items:center;width:42px;height:42px;border-radius:14px 14px 5px 14px;background:var(--c);color:var(--on);flex:none}.go:disabled{opacity:.45;cursor:default}
.held{display:flex;align-items:center;gap:6px;margin:6px 10px -2px;font-size:14px;color:var(--soft)}.held b{color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.held svg{width:16px;height:16px;flex:none}
.headpic{flex:none;perspective:300px}.pic.human,.is.human{display:grid;place-items:center;overflow:hidden;border-radius:50% 50% 14% 50%;font-weight:750;font-size:15px;line-height:1}.pic.human img,.is.human img{display:block;width:100%;height:100%;object-fit:cover}.m .pic.human,.think .pic.human{font-size:12px}.pic.human svg{width:62%;height:62%}
.launch .is.human{width:52px;height:52px;font-size:19px}.launch:has(.is.human){background:var(--sheet)}
.turn{animation:turn .62s cubic-bezier(.3,1.3,.5,1)}@keyframes turn{from{transform:rotateY(-180deg) scale(.7)}55%{transform:rotateY(12deg) scale(1.08)}to{transform:none}}
.b small{display:block;margin-bottom:2px;font-size:12.5px;font-weight:700;color:var(--soft)}
.line.came{display:flex;align-items:center;gap:7px;padding:5px 13px 5px 6px;border-radius:16px;background:var(--bubble);color:var(--text);font-weight:600}.line.came .pic{width:24px;height:24px;font-size:9.5px}.line.came.new{animation:came .5s cubic-bezier(.2,1.5,.4,1)}@keyframes came{from{opacity:0;transform:scale(.7)}}
.stub{--hole:7px;display:flex;align-items:center;gap:10px;margin:10px 10px 0;padding:9px 16px;font-size:13.5px;background:var(--bubble);border-radius:12px;-webkit-mask:radial-gradient(circle var(--hole) at 62px 0,#0000 98%,#000) top/100% 51% no-repeat,radial-gradient(circle var(--hole) at 62px 100%,#0000 98%,#000) bottom/100% 51% no-repeat;mask:radial-gradient(circle var(--hole) at 62px 0,#0000 98%,#000) top/100% 51% no-repeat,radial-gradient(circle var(--hole) at 62px 100%,#0000 98%,#000) bottom/100% 51% no-repeat;animation:rise .34s cubic-bezier(.2,.9,.3,1.1)}
.stub b{flex:none;width:36px;font-size:15px;font-weight:750;font-variant-numeric:tabular-nums}.stub span{flex:1;padding-left:14px;border-left:2px dashed var(--line);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--soft)}.stub i{flex:none;font-style:normal;font-weight:650}
.ticket .tname{font-size:16px;font-weight:700}.dots{display:inline-flex;gap:3px}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;animation:hop 1.1s infinite ease-in-out}.dots i:nth-child(2){animation-delay:.14s}.dots i:nth-child(3){animation-delay:.28s}@keyframes hop{30%{transform:translateY(-4px)}60%{transform:none}}
.chip{transition:transform .14s,border-color .14s}.chip:active,.tool:active,.go:active{transform:scale(.95)}
.foot{text-align:center;font-size:12px;padding:5px 0 1px;color:var(--onframe);opacity:.86}.foot b{font-weight:700}
.tip{position:absolute;right:0;bottom:76px;width:min(280px,calc(100vw - 28px));padding:14px 15px 12px;border-radius:18px 18px 5px 18px;background:var(--sheet);color:var(--text);box-shadow:0 0 0 1px rgba(7,28,33,.1),0 14px 40px rgba(7,28,33,.26);animation:rise .28s cubic-bezier(.2,.9,.3,1.1);transform-origin:100% 100%}
.tip p{margin:0 0 10px}.tip .row{display:flex;gap:6px}
.held .chip{flex:none;min-height:32px;padding:3px 11px;font-size:13px}
.rec{position:fixed;z-index:2147483002;left:16px;bottom:16px;display:flex;flex-direction:column;gap:8px;width:min(340px,calc(100vw - 32px));max-height:min(560px,calc(100dvh - 32px));padding:15px 16px 11px;border-radius:20px;background:#071c21;color:#eaf4f1;box-shadow:0 0 0 1px #2d6e7e,0 18px 50px rgba(7,28,33,.45);font:400 15px/1.45 "Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;color-scheme:dark;--focus:#c6de41}
.rec p,.rec ol{margin:0}.rec .soft{color:#9fbabf;font-size:14px}.rec .err{color:#ff9d85;text-align:left}
.rec ol{flex:1;overflow-y:auto;padding-left:22px;scrollbar-width:thin}.rec li{padding:3px 0;overflow-wrap:anywhere}.rec li textarea{display:block;width:100%;margin:4px 0 6px;padding:8px 10px;border:1.5px solid #2d6e7e;border-radius:11px;background:#123239;resize:vertical;font-size:16px}
.rec .row{display:flex;flex-wrap:wrap;align-items:center;gap:4px}.rec .count{color:inherit}
.rec button{min-height:38px;padding:0 12px;border-radius:12px;font-weight:600;font-size:14px}.rec button:hover{background:#1d4c58}.rec .main,.rec .main:hover{background:#c6de41;color:#071c21}
.live{display:inline-block;width:10px;height:10px;margin-right:8px;border-radius:50%;background:#ff5d3b;animation:live 1.4s infinite}@keyframes live{50%{opacity:.35}}

.guide{position:fixed;inset:0;z-index:2147483001;pointer-events:none;font-family:"Plus Jakarta Sans Variable","Plus Jakarta Sans",system-ui,"Noto Sans Bengali",sans-serif;font-size:15px;line-height:1.45;color:#071c21;--focus:#2d6e7e}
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
@media(max-width:520px){.wrap{right:14px;bottom:14px}.wrap.open{right:0;bottom:0;left:0}.panel{position:static;width:100%;height:min(88dvh,720px);border-radius:26px 26px 0 0}.b{max-width:78vw}}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
`;
