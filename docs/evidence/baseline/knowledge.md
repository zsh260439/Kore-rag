# knowledge 模块样式基线（koreai-app.html 1440x900 实测）

来源：C:/Users/123/WorkBuddy/2026-11-13-00-32-07/koreai-app.html；完整数据 docs/evidence/console-baseline.json；色值 token 见 apps/client/src/styles/theme.css。

## kb-list 结构
```
div#kbListPage.page
  div.ph
    div
      h1
      div#kbSub.ph-sub
    div.ph-r
      button#btnKbNew.btn.primary
  div#kbFunnel.funnel
    div.fn
      div.k
      div.v
        span.u
      i
    div.fn
      div.k
      div.v
        span.u
      i
    div.fn
      div.k
      div.v
        span.u
      i
    div.fn
      div.k
      div.v
        span.u
      i
  div#kbGrid.kbgrid
    div.kbc
      div.sts
        span.dot.r
      div.hd
        span.kbic
        h3
      div.desc
      div.kbmix
        i.ok
        i.prog
      div.kblegend
        span
          u
        span
          u
      div.stats
        span
          b
        span
          b
        span
          b
      div.kbmeta
        span
        i.sep3
        span.r
      div.acts
        button.abtn
        button.abtn
    div.kbc
      div.sts
      div.hd
        span.kbic
        h3
      div.desc
      div.kbmix
        i.ok
      div.kblegend
        span
          u
      div.stats
        span
          b
        span
          b
        span
          b
      div.kbmeta
        span
        i.sep3
        span.r
      div.acts
        button.abtn
        button.abtn
    div.kbc
      div.sts
      div.hd
        span.kbic
        h3
      div.desc
      div.kbmix
        i.ok
      div.kblegend
        span
          u
      div.stats
        span
          b
        span
          b
        span
          b
      div.kbmeta
        span
        i.sep3
        span.r
      div.acts
        button.abtn
        button.abtn
    div.kbc
      div.sts
        span.dot.e
      div.hd
        span.kbic
        h3
      div.desc
      div.kbmix
        i.ok
        i.err
      div.kblegend
        span
          u
        span
          u
      div.stats
        span
          b
        span
          b
        span
          b
      div.kbmeta
        span
        i.sep3
        span.r
      div.acts
        button.abtn
        button.abtn
  div#kbSubs.subs
    div.subs-h
      h3
      span.note
      div.r
        button#btnKbRebuild.btn.sm
    div.act-h
      span
      span
      span
      span
      span
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.prog
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
    div.act
      span.tm
      span.kb
      span.nm
      span.rs
      span.st
        span.badge.ok
          i.b
```

## kb-list computed style（按 tag+class 去重）
```
div#kbListPage.page [1180x808] display=block padding=24px 32px 56px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1180px height=808px maxWidth=1240px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ph [1106x55] display=flex gap=20px margin=0px 0px 20px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=54.75px alignItems=flow-end justifyContent=space-between fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div [211x55] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=211.234px height=54.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h1 [211x30] display=flex fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=211.234px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#kbSub.ph-sub [211x19] display=flex gap=8px margin=6px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=211.234px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ph-r [108x33] display=flex gap=6px padding=0px 0px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=107.5px height=33px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnKbNew.btn.primary [108x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=107.5px height=31px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div#kbFunnel.funnel [1106x73] display=grid gridTemplateColumns=276px 276px 276px 276px margin=18px 0px 20px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=1106px height=72.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.fn [276x71] display=block padding=13px 16px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=276px height=70.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.k [244x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=244px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.v [244x25] display=block margin=3px 0px 0px fontSize=21px fontWeight=600 lineHeight=25.2px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=244px height=25.1875px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.u [10x12] display=inline margin=0px 0px 0px 4px fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div#kbGrid.kbgrid [1106x401] display=grid gridTemplateColumns=359.328px 359.328px 359.344px gap=14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=401.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.kbc [359x194] display=block padding=16px 18px 13px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) boxShadow=rgba(32, 42, 48, 0.03) 0px 1px 2px 0px width=359.328px height=193.625px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.sts [5x5] display=flex gap=5px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.dot.r [5x5] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(138, 108, 40) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hd [321x30] display=flex gap=10px padding=0px 16px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=321.328px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.kbic [30x30] display=grid gridTemplateColumns=30px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=8px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=30px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h3 [265x20] display=block fontSize=15px fontWeight=650 lineHeight=20.25px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=265.328px height=20.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.desc [321x21] display=flow-root margin=7px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=20.625px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=321.328px height=20.625px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.kbmix [321x2] display=flex gap=2px margin=14px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(229, 233, 228) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=321.328px height=2px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.ok [0x2] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=255.469px height=2px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.prog [0x2] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=63.8594px height=2px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.stats [321x17] display=flex gap=14px margin=10px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=321.328px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span [47x17] display=flex gap=4px padding=0px 12px 0px 0px margin=0px 12px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=46.6094px height=17.25px alignItems=baseline fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
b [7x12] display=block fontSize=12px fontWeight=500 lineHeight=12px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=6.60938px height=12px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.kbmeta [321x16] display=flex gap=8px padding=0px 72px 0px 0px margin=10px 0px 0px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=321.328px height=15.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.sep3 [1x9] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) backgroundColor=rgb(217, 223, 218) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=1px height=9px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.r [46x16] display=block margin=0px 0px 0px 141.453px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=45.7656px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.acts [321x26] display=flex gap=2px margin=10px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=321.328px height=26px alignItems=center justifyContent=flow-end fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.abtn [28x26] display=grid gridTemplateColumns=28px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(120, 132, 138) borderRadius=5px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=28px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.dot.e [5x5] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(179, 64, 42) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.err [0x2] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(179, 64, 42) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=63.8594px height=2px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#kbSubs.subs [1106x387] display=block margin=36px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=386.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.subs-h [1106x38] display=flex gap=12px padding=0px 0px 12px margin=0px 0px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=38px alignItems=baseline justifyContent=space-between fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.note [140x11] display=block fontSize=10.5px fontWeight=400 lineHeight=10.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=139.641px height=10.5px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.r [87x26] display=flex gap=6px margin=0px 0px 0px 803.359px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=87px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnKbRebuild.btn.sm [87x26] display=flex gap=6px padding=0px 9px fontSize=12px fontWeight=500 lineHeight=18px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=87px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.act-h [1106x19] display=grid gridTemplateColumns=64px 124px 688px 86px 92px gap=12px padding=0px 2px 8px fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=1106px height=18.5px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.act [1106x41] display=grid gridTemplateColumns=64px 124px 692px 86px 92px gap=12px fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=1106px height=41px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.tm [64x11] display=block fontSize=11px fontWeight=400 lineHeight=11px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=64px height=11px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.kb [124x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=124px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.nm [692x19] display=block fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=692px height=18.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.rs [86x11] display=block fontSize=11px fontWeight=400 lineHeight=11px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=86px height=11px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.st [92x20] display=flex fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=92px height=20px justifyContent=flow-end fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.badge.prog [59x20] display=flex gap=5px padding=0px 8px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=999px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=59px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
i.b [5x5] display=block fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(23, 107, 117) backgroundColor=rgb(23, 107, 117) borderRadius=50% border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.badge.ok [58x20] display=flex gap=5px padding=0px 8px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(43, 122, 106) backgroundColor=rgba(43, 122, 106, 0.1) borderRadius=999px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=58px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
```

## kb-docs 结构
```
div#kbDocsPage.page
  div.ph
    div
      h1
        button#btnKbBack.back
        span#kbName
      div.ph-sub
        span#kbCount
        span#kbChunks
        span#kbVer
    div.ph-r
      div.ssearch.lg
        input#kbSearch
      button#btnTrash.btn
        span#trashN.cnt
      button#btnKbCfg.btn
      button#btnHit.btn
      button#btnAdd.btn.primary
  div#kbTabs.tabs
    button.tab.on
      span
    button.tab
      span
    button.tab
      span
    button.tab
      span
  div.tblwrap
    table.tbl
      thead
        tr
          th.cb
          th
          th.num
          th.num
          th
          th
          th.num
          th.num
          th.acts2
      tbody#kbBody
        tr
          td.cb
          td
          td.num
          td.num
          td
          td
          td.num
          td.num
          td.acts2
        tr
          td.cb
          td
          td.num
          td.num
          td
          td
          td.num
          td.num
          td.acts2
        tr
          td.cb
          td
          td.num
          td.num
          td
          td
          td.num
          td.num
          td.acts2
        tr
          td.cb
          td
          td.num
          td.num
          td
          td
          td.num
          td.num
          td.acts2
        tr
          td.cb
          td
          td.num
          td.num
          td
          td
          td.num
          td.num
          td.acts2
  div#kbPanels.dgrid
    div.dcard
      div.dc-h
        h4
        span.n
        span.r
      div.dist
        i
        i
        i
        i
        i
        i
        i
        i
        i
        i
        i
        i
      div.dist-x
        span
        span
        span
      div.kvmini
        div
          div.k
          div.v
        div
          div.k
          div.v
        div
          div.k
          div.v
        div
          div.k
          div.v
    div.dcard
      div.dc-h
        h4
        span.n
        span.r
      div.wlist
        div.wli
          i.sdot.ok
          span.nm
          span.t
        div.wli
          i.sdot.ok
          span.nm
          span.t
        div.wli
          i.sdot.ok
          span.nm
          span.t
        div.wli
          i.sdot.ok
          span.nm
          span.t
      div.dc-h
        h4
        span#cfgJump.r
      div.kvmini
        div
          div.k
          div.v
        div
          div.k
          div.v
        div
          div.k
          div.v
        div
          div.k
          div.v
```

## kb-docs computed style（按 tag+class 去重）
```
div#kbDocsPage.page [1180x808] display=block padding=24px 32px 56px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1180px height=808px maxWidth=1240px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ph [1106x55] display=flex gap=20px margin=0px 0px 20px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=54.75px alignItems=flow-end justifyContent=space-between fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div [192x55] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=192.391px height=54.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h1 [192x30] display=flex fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=192.391px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnKbBack.back [26x26] display=grid gridTemplateColumns=26px margin=0px 6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(120, 132, 138) borderRadius=5px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=26px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span#kbName [118x30] display=block fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=117.844px height=30px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ph-sub [192x19] display=flex gap=8px margin=6px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=192.391px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ph-r [639x33] display=flex gap=6px padding=0px 0px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=638.5px height=33px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ssearch.lg [220x31] display=flex gap=6px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(120, 132, 138) backgroundColor=rgb(255, 255, 255) borderRadius=999px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=220px height=31px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
input#kbSearch [172x19] display=block fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=172px height=18.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnTrash.btn [110x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=109.5px height=31px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span#trashN.cnt [16x16] display=block padding=0px 4px margin=0px 0px 0px 5px fontSize=10px fontWeight=500 lineHeight=16px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderRadius=999px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=16px height=16px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
button#btnAdd.btn.primary [95x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=95px height=31px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div#kbTabs.tabs [1106x35] display=flex gap=2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=1106px height=35px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.tab.on [59x34] display=flex gap=6px padding=0px 11px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) borderRadius=5px 5px 0px 0px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=58.7812px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.tab [59x34] display=flex gap=6px padding=0px 11px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(120, 132, 138) borderRadius=5px 5px 0px 0px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=58.7812px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tblwrap [1106x279] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=0px 0px 12px 12px borderBottom=1px solid rgb(229, 233, 228) width=1106px height=279px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
table.tbl [1104x278] display=table fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1104px height=278px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
thead [1104x38] display=table-header-group fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1104px height=38px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
tr [1104x38] display=table-row fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1104px height=38px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
th.cb [36x38] display=table-cell padding=0px 0px 0px 12px fontSize=11px fontWeight=500 lineHeight=11px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=36px height=38px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th [427x38] display=table-cell padding=0px 12px fontSize=11px fontWeight=500 lineHeight=11px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=427.078px height=38px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.num [64x38] display=table-cell padding=0px 12px fontSize=12px fontWeight=400 lineHeight=12px color=rgb(89, 101, 107) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=64.1094px height=38px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.acts2 [81x38] display=table-cell padding=0px 12px fontSize=11px fontWeight=500 lineHeight=11px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=81px height=38px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
tbody#kbBody [1104x240] display=table-row-group fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1104px height=240px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
td.cb [36x48] display=table-cell padding=0px 0px 0px 12px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=36px height=48px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
td [427x48] display=table-cell padding=0px 12px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=427.078px height=48px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.docn [403x22] display=flex gap=9px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=403.078px height=22px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.ext.md [22x22] display=grid gridTemplateColumns=20px fontSize=9.5px fontWeight=600 lineHeight=9.5px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=4px border=1px solid rgba(0, 0, 0, 0) borderBottom=1px solid rgba(0, 0, 0, 0) width=22px height=22px alignItems=center fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.nm [221x20] display=block fontSize=13px fontWeight=500 lineHeight=19.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=221.125px height=19.5px maxWidth=274.447px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.num [64x48] display=table-cell padding=0px 12px fontSize=12px fontWeight=400 lineHeight=12px color=rgb(89, 101, 107) borderBottom=1px solid rgb(229, 233, 228) width=64.1094px height=48px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.badge.ok [47x20] display=inline-flex gap=5px padding=0px 8px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(43, 122, 106) backgroundColor=rgba(43, 122, 106, 0.1) borderRadius=999px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=47px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
i.b [4x4] display=block fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(43, 122, 106) backgroundColor=rgb(43, 122, 106) borderRadius=50% border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=4px height=4px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.dch [57x12] display=inline-flex gap=6px fontSize=12px fontWeight=400 lineHeight=12px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=57.2031px height=12px alignItems=center justifyContent=flow-end fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
i [38x3] display=block fontSize=12px fontWeight=400 lineHeight=12px color=rgb(89, 101, 107) backgroundColor=rgb(236, 238, 242) borderRadius=2px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=38px height=3px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
u [0x3] display=block fontSize=12px fontWeight=400 lineHeight=12px color=rgb(89, 101, 107) backgroundColor=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=34.1875px height=3px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
td.acts2 [81x48] display=table-cell padding=0px 12px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=81px height=48px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.rowact [57x26] display=flex gap=1px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=57px height=26px justifyContent=flow-end fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.abtn [28x26] display=grid gridTemplateColumns=28px fontSize=13px fontWeight=400 lineHeight=19.5px color=rgb(120, 132, 138) borderRadius=5px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=28px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.badge.prog [59x20] display=inline-flex gap=5px padding=0px 8px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=999px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=59px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div#kbPanels.dgrid [1106x335] display=grid gridTemplateColumns=662.547px 427.453px gap=16px margin=16px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1106px height=335px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.dcard [663x335] display=block padding=13px 15px 15px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=662.547px height=335px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.dc-h [631x18] display=flex gap=8px margin=0px 0px 11px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=630.547px height=17.75px alignItems=baseline fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h4 [69x17] display=block fontSize=11.5px fontWeight=600 lineHeight=17.25px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=69px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.n [32x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=32.0938px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.r [82x16] display=block margin=0px 0px 0px 431.766px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=81.6875px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.dist [631x72] display=flex gap=5px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=630.547px height=72px alignItems=flow-end fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.dist-x [631x14] display=flex margin=8px 0px 0px fontSize=9.5px fontWeight=400 lineHeight=14.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=630.547px height=14.25px justifyContent=space-between fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.kvmini [631x101] display=grid gridTemplateColumns=313.766px 313.781px gap=1px margin=13px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(229, 233, 228) borderRadius=6px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=630.547px height=100.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.k [296x15] display=block fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=295.766px height=15px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.v [296x19] display=block margin=1px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=295.766px height=18.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.wlist [395x136] display=flex flexDirection=column margin=2px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=395.453px height=136px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.wli [395x34] display=flex gap=9px padding=7px 0px fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=395.453px height=34px minHeight=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.sdot.ok [5x5] display=block fontSize=12.5px fontWeight=400 lineHeight=18.75px color=rgb(48, 60, 66) backgroundColor=rgb(43, 122, 106) borderRadius=50% border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.t [78x11] display=flex gap=6px fontSize=10.5px fontWeight=400 lineHeight=10.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=77.8281px height=10.5px alignItems=center fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
```

