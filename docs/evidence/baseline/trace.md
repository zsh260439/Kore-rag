# trace 模块样式基线（koreai-app.html 1440x900 实测）

来源：C:/Users/123/WorkBuddy/2026-11-13-00-32-07/koreai-app.html；完整数据 docs/evidence/console-baseline.json；色值 token 见 apps/client/src/styles/theme.css。

## trace 结构
```
section#view-trace.view.on.viewin
  div.page.nopad
    div.tw
      div.runs
        div.rh
          div.ssearch
        div.rfilt
          button.rf.on
          button.rf
          button.rf
          button.rf
          button.rf
        div#runList.runlist
          div.run.on
          div.run
          div.run
          div.run
      div#runDetail.rd
        div.rd-pick
          select#runPick.csel
        div#rdMain.rd-main
          div.tr-head
          div.mx.sticky
          div.sharebar
          div.sec
          div.sec
          div.sec
        aside#insp.insp
          div.insp-h
          div.i-sec
          div.i-sec
          div.i-sec
          div.i-sec
          div.i-sec
          div.i-sec
          div.insp-foot
```

## trace computed style（按 tag+class 去重）
```
section#view-trace.view.on.viewin [1180x808] display=flex flexDirection=column fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1180px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.page.nopad [1180x808] display=flex flexDirection=column fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1180px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tw [1180x808] display=grid gridTemplateColumns=252px 928px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1180px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.runs [252x808] display=flex flexDirection=column fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 249) borderBottom=0px none rgb(32, 42, 48) width=252px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.rh [251x42] display=flex gap=8px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=251px height=42px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.ssearch [227x28] display=flex gap=6px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(120, 132, 138) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=227px height=28px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
input#runSearch [190x18] display=block fontSize=12px fontWeight=400 lineHeight=18px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=190px height=18px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.rfilt [251x68] display=flex gap=3px padding=8px 10px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=251px height=68px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.rf.on [49x24] display=block padding=0px 8px fontSize=11.5px fontWeight=600 lineHeight=17.25px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=999px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) boxShadow=rgb(229, 233, 228) 0px 0px 0px 1px inset width=48.5px height=24px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.c [6x12] display=inline margin=0px 0px 0px 4px fontSize=10px fontWeight=600 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
button.rf [49x24] display=block padding=0px 8px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) borderRadius=999px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=48.5px height=24px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#runList.runlist [251x698] display=block padding=6px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=251px height=698px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.run.on [239x73] display=block padding=9px 10px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) boxShadow=rgb(229, 233, 228) 0px 0px 0px 1px inset width=239px height=73.4375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.l1 [219x17] display=flex gap=6px fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=219px height=16.5px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.sdot.ok [5x5] display=block fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) backgroundColor=rgb(43, 122, 106) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.id [59x17] display=block fontSize=11px fontWeight=500 lineHeight=16.5px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=59.3906px height=16.5px maxWidth=120px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
span.ms [28x15] display=block margin=0px 0px 0px 115.109px fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=27.5px height=15px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.l2 [219x16] display=block padding=0px 0px 0px 12px margin=4px 0px 0px fontSize=11px fontWeight=400 lineHeight=15.95px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=219px height=15.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.l3 [219x15] display=flex gap=5px padding=0px 0px 0px 12px margin=4px 0px 0px fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=219px height=15px alignItems=center fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span [28x15] display=block margin=0px 0px 0px 61.0312px fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=27.5px height=15px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.run [239x73] display=block padding=9px 10px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=239px height=73.4375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.sdot.err [5x5] display=block fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) backgroundColor=rgb(179, 64, 42) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.sdot.live [5x5] display=block fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=5px height=5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#runDetail.rd [928x808] display=grid gridTemplateColumns=588px 340px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=928px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#rdMain.rd-main [588x808] display=block padding=0px 22px 44px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=588px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-head [578x149] display=block padding=15px 22px 9px margin=0px -22px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(251, 251, 252) borderBottom=1px solid rgba(0, 0, 0, 0) width=578px height=149.219px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-h [534x65] display=flex gap=12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=65.2969px alignItems=flow-start fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div [298x65] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297.562px height=65.2969px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-id [298x17] display=flex gap=7px fontSize=14px fontWeight=500 lineHeight=16.8px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297.562px height=16.7969px alignItems=center fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tr-meta [298x42] display=flex gap=7px margin=7px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=297.562px height=41.5px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.sep2 [3x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(198, 207, 201) border=0px none rgb(198, 207, 201) borderBottom=0px none rgb(198, 207, 201) width=2.78125px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
b [50x17] display=block fontSize=11.5px fontWeight=500 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=49.5312px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-acts [224x26] display=flex gap=6px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=224.438px height=26px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnCopyRun.btn.sm [79x26] display=flex gap=6px padding=0px 9px fontSize=12px fontWeight=500 lineHeight=18px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=79.2188px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.tr-q [534x23] display=flow-root margin=15px 0px 0px fontSize=14px fontWeight=400 lineHeight=22.68px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=22.6719px maxWidth=607.537px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-rw [534x17] display=flex gap=6px margin=4px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=534px height=17.25px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.v [238x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=237.578px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.mx.sticky [578x69] display=grid gridTemplateColumns=115.594px 115.594px 115.609px 115.594px 115.594px margin=16px -22px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderBottom=1px solid rgb(229, 233, 228) boxShadow=rgba(16, 24, 40, 0.22) 0px 8px 14px -12px width=578px height=68.6875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.mx-i [116x67] display=block padding=10px 12px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=115.594px height=66.6875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.k [91x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=90.5938px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.v [91x19] display=block margin=3px 0px 0px fontSize=16px fontWeight=500 lineHeight=19.2px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=90.5938px height=19.1875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.s [91x16] display=block margin=1px 0px 0px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=90.5938px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.sharebar [534x6] display=flex gap=2px margin=8px 0px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i [91x6] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(89, 101, 107) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=90.8281px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.sec [534x399] display=block margin=22px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=399px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.sec-h [534x20] display=flex gap=8px margin=0px 0px 9px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h3 [36x18] display=block fontSize=12px fontWeight=600 lineHeight=18px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=36.375px height=18px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.note [185x17] display=block fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=185.406px height=16.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.kbd-hint [93x14] display=inline fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(182, 187, 196) border=0px none rgb(182, 187, 196) borderBottom=0px none rgb(182, 187, 196) fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-h [534x19] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px 5px fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=534px height=19px alignItems=flow-end fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.tl-scale [244x13] display=block fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=244px height=13px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.r [58x10] display=block fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=58px height=9.5px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl [534x351] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=351px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-row.on.open [534x34] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=5px borderBottom=1px solid rgb(229, 233, 228) width=534px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-name [196x19] display=flex gap=6px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=196px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.tl-pad [12x12] display=block fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=12px height=12px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.nm [50x19] display=block fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=50px height=18.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.svc [36x14] display=block padding=2px 4px fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(241, 243, 246) borderRadius=3px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=35.5px height=14px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-track [244x18] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=244px height=18px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.tl-bar [42x7] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=42.125px height=7px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-ms [58x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=58px height=15.75px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-row.open [534x34] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=5px borderBottom=1px solid rgb(229, 233, 228) width=534px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-ms.hi [58x16] display=block fontSize=10.5px fontWeight=600 lineHeight=15.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=58px height=15.75px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-kids [534x120] display=grid gridTemplateColumns=534px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=120px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-sub [534x30] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=534px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.r [87x26] display=flex gap=6px margin=0px 0px 0px 222.359px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=87px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.funnel [534x73] display=grid gridTemplateColumns=133px 133px 133px 133px margin=0px 0px 20px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=72.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.fn [133x71] display=block padding=13px 16px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=133px height=70.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.u [10x12] display=inline margin=0px 0px 0px 4px fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.hits [534x262] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=262px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hits-h [532x30] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=532px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hit-row [532x46] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=532px height=46px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.hit-n [26x13] display=block fontSize=11px fontWeight=400 color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=26px height=13px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.hit-doc [154x35] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=154px height=34.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.sc [72x23] display=flex flexDirection=column gap=3px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=72px height=22.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hit-row.off [532x46] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=532px height=46px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.tagdrop [28x15] display=inline-block padding=0px 3px margin=0px 0px 0px 5px fontSize=10px fontWeight=400 lineHeight=13px color=rgb(120, 132, 138) borderRadius=3px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=28px height=15px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.ans [534x140] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=139.578px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
p [504x66] display=block fontSize=13px fontWeight=400 lineHeight=22.1px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=504px height=66.2812px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.ref [14x14] display=inline-block padding=0px 3px margin=0px 1px fontSize=9.5px fontWeight=500 lineHeight=13px color=rgb(89, 101, 107) borderRadius=3px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=14px height=14px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.ans-f [504x38] display=flex gap=5px padding=10px 0px 0px margin=9px 0px 0px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) backgroundColor=rgb(252, 252, 253) borderRadius=7px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=504px height=38.2969px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.ans-s [170x26] display=flex gap=6px padding=6px 11px margin=0px 0px 0px 208.281px fontSize=11px fontWeight=400 lineHeight=14.3px color=rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=169.719px height=26.2969px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
aside#insp.insp [340x808] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderBottom=0px none rgb(32, 42, 48) width=340px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.insp-h [329x68] display=block padding=14px 16px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=329px height=67.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.t [297x19] display=flex gap=7px fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.ichip [23x18] display=flex gap=4px padding=0px 5px fontSize=10px fontWeight=600 lineHeight=15px color=rgb(43, 122, 106) backgroundColor=rgba(43, 122, 106, 0.1) borderRadius=3px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=22.5469px height=18px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.i-sec [329x147] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=329px height=146.578px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h4 [301x15] display=flex gap=6px margin=0px 0px 7px fontSize=10px fontWeight=500 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=301px height=15px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.iv [301x26] display=grid gridTemplateColumns=70px 223px gap=8px padding=2.5px 0px fontSize=12.5px fontWeight=400 lineHeight=20px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=25.5938px alignItems=baseline fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.k [70x18] display=block fontSize=11px fontWeight=400 lineHeight=17.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=70px height=17.5938px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.v.mono [223x17] display=block fontSize=10.5px fontWeight=400 lineHeight=16.8px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=223px height=16.7969px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.costbar [301x6] display=flex gap=1.5px margin=3px 0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.costleg [301x34] display=flex gap=4px 11px fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=301px height=34px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
u [6x6] display=block fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) backgroundColor=rgb(23, 107, 117) borderRadius=1.5px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=6px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.io [301x48] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=5px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=48.3906px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.io-n [60x14] display=block margin=0px 0px 0px 6px fontSize=9.5px fontWeight=400 lineHeight=14.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=60.2344px height=14.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.cp [25x16] display=block padding=0px 2px margin=0px 0px 0px 176.562px fontSize=10.5px fontWeight=500 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=25px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
pre [301x260] display=block padding=9px 10px fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(89, 101, 107) backgroundColor=rgb(247, 248, 250) borderRadius=6px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=301px height=260px fontFamily=monospace whiteSpace=pre-wrap
i.jk [32x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(141, 63, 109) border=0px none rgb(141, 63, 109) borderBottom=0px none rgb(141, 63, 109) fontFamily=monospace whiteSpace=pre-wrap
i.js [53x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(56, 118, 74) border=0px none rgb(56, 118, 74) borderBottom=0px none rgb(56, 118, 74) fontFamily=monospace whiteSpace=pre-wrap
i.jn [16x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(23, 107, 117) border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) fontFamily=monospace whiteSpace=pre-wrap
i.jb [21x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(154, 100, 0) border=0px none rgb(154, 100, 0) borderBottom=0px none rgb(154, 100, 0) fontFamily=monospace whiteSpace=pre-wrap
div.insp-foot [329x43] display=flex gap=8px padding=8px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=0px none rgb(32, 42, 48) width=329px height=43px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.pos [31x17] display=block margin=0px 53.2188px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=30.5625px height=16.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
```

## trace-detail 结构
```
div#runDetail.rd
  div.rd-pick
    select#runPick.csel
      option
      option
      option
      option
  div#rdMain.rd-main
    div.tr-head
      div.tr-h
        div
          div.tr-id
          div.tr-meta
        div.tr-acts
          button#btnCopyRun.btn.sm
          button#btnRunJson.btn.sm
          button#btnRerun.btn.sm
      div.tr-q
      div.tr-rw
        span
        span.v
    div.mx.sticky
      div.mx-i
        div.k
        div.v
        div.s
        span.mb
          u
      div.mx-i
        div.k
        div.v
        div.s
        span.mb
          u
      div.mx-i
        div.k
        div.v
        div.s
        span.mb
          u
      div.mx-i
        div.k
        div.v
        div.s
        span.mb
          u
      div.mx-i
        div.k
        div.v
        div.s
        span.mb
          u
    div.sharebar
      i
      i
      i
      i
      i
    div.sec
      div.sec-h
        h3
        span.note
          span.kbd-hint
      div.tl-h
        span
        span.tl-scale
          i
          i
          i
          i
          i
        span.r
      div.tl
        div.tl-row.on.open
          div.tl-name
          div.tl-track
          div.tl-ms
        div.tl-row.open
          div.tl-name
          div.tl-track
          div.tl-ms
        div.tl-row.open
          div.tl-name
          div.tl-track
          div.tl-ms.hi
        div.tl-kids
          div
        div.tl-row.open
          div.tl-name
          div.tl-track
          div.tl-ms
        div.tl-row.open
          div.tl-name
          div.tl-track
          div.tl-ms.hi
        div.tl-kids
          div
    div.sec
      div.sec-h
        h3
        span.note
        div.r
          button#btnHitTrace.btn.sm
      div.funnel
        div.fn
          div.k
          div.v
          i
        div.fn
          div.k
          div.v
          i
        div.fn
          div.k
          div.v
          i
        div.fn
          div.k
          div.v
          i
      div.hits
        div.hits-h
          span
          span
          span
          span
          span
          span
        div.hit-row
          span.hit-n
          span.hit-doc
          span.sc
          span.sc
          span.sc
          span.sc
        div.hit-row
          span.hit-n
          span.hit-doc
          span.sc
          span.sc
          span.sc
          span.sc
        div.hit-row
          span.hit-n
          span.hit-doc
          span.sc
          span.sc
          span.sc
          span.sc
        div.hit-row.off
          span.hit-n
          span.hit-doc
          span.sc
          span.sc
          span.sc
          span.sc
        div.hit-row.off
          span.hit-n
          span.hit-doc
          span.sc
          span.sc
          span.sc
          span.sc
    div.sec
      div.sec-h
        h3
        span.note
        div.r
          button#btnOpenChat.btn.sm
      div.ans
        p
          button.ref
          button.ref
        div.ans-f
          span
          button.ref
          button.ref
          button.ref
          span.ans-s
  aside#insp.insp
    div.insp-h
      div.t
        span.ichip
      div.s
    div.i-sec
      h4
      div.iv
        span.k
        span.v
      div.iv
        span.k
        span.v
      div.iv
        span.k
        span.v
      div.iv
        span.k
        span.v.mono
    div.i-sec
      h4
      div.costbar
        i
        i
        i
        i
        i
      div.costleg
        span
          u
        span
          u
        span
          u
        span
          u
        span
          u
    div.i-sec
      h4
      div.io
        div.iv
          span.k
          span.v
        div.iv
          span.k
          span.v.mono
    div.i-sec
      h4
      div.io
        div.iv
          span.k
          span.v.mono
    div.i-sec
      h4
      div.io
        div.iv
          span.k
          span.v.mono
        div.iv
          span.k
          span.v.mono
        div.iv
          span.k
          span.v
        div.iv
          span.k
          span.v.mono
    div.i-sec
      h4
        span.io-n
        button.cp
      pre
        i.jk
        i.js
        i.jk
        i.js
        i.jk
        i.jn
        i.jk
        i.jn
        i.jk
        i.js
        i.jk
        i.js
    div.insp-foot
      button.btn.sm
      span.pos
      button.btn.sm
```

## trace-detail computed style（按 tag+class 去重）
```
div#runDetail.rd [928x808] display=grid gridTemplateColumns=588px 340px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=928px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div#rdMain.rd-main [588x808] display=block padding=0px 22px 44px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=588px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-head [578x149] display=block padding=15px 22px 9px margin=0px -22px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(251, 251, 252) borderBottom=1px solid rgba(0, 0, 0, 0) width=578px height=149.219px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-h [534x65] display=flex gap=12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=65.2969px alignItems=flow-start fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div [298x65] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297.562px height=65.2969px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-id [298x17] display=flex gap=7px fontSize=14px fontWeight=500 lineHeight=16.8px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297.562px height=16.7969px alignItems=center fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
i.sdot.ok [7x7] display=block fontSize=14px fontWeight=500 lineHeight=16.8px color=rgb(32, 42, 48) backgroundColor=rgb(43, 122, 106) borderRadius=50% border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=7px height=7px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tr-meta [298x42] display=flex gap=7px margin=7px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=297.562px height=41.5px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span [113x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=113.312px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.sep2 [3x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(198, 207, 201) border=0px none rgb(198, 207, 201) borderBottom=0px none rgb(198, 207, 201) width=2.78125px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
b [50x17] display=block fontSize=11.5px fontWeight=500 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=49.5312px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-acts [224x26] display=flex gap=6px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=224.438px height=26px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button#btnCopyRun.btn.sm [79x26] display=flex gap=6px padding=0px 9px fontSize=12px fontWeight=500 lineHeight=18px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=79.2188px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.tr-q [534x23] display=flow-root margin=15px 0px 0px fontSize=14px fontWeight=400 lineHeight=22.68px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=22.6719px maxWidth=607.537px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tr-rw [534x17] display=flex gap=6px margin=4px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=534px height=17.25px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.v [238x17] display=block fontSize=11.5px fontWeight=400 lineHeight=17.25px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=237.578px height=17.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.mx.sticky [578x69] display=grid gridTemplateColumns=115.594px 115.594px 115.609px 115.594px 115.594px margin=16px -22px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderBottom=1px solid rgb(229, 233, 228) boxShadow=rgba(16, 24, 40, 0.22) 0px 8px 14px -12px width=578px height=68.6875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.mx-i [116x67] display=block padding=10px 12px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=115.594px height=66.6875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.k [91x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=90.5938px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.v [91x19] display=block margin=3px 0px 0px fontSize=16px fontWeight=500 lineHeight=19.2px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=90.5938px height=19.1875px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.s [91x16] display=block margin=1px 0px 0px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=90.5938px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.sharebar [534x6] display=flex gap=2px margin=8px 0px 2px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i [91x6] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(89, 101, 107) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=90.8281px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.sec [534x399] display=block margin=22px 0px 0px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=399px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.sec-h [534x20] display=flex gap=8px margin=0px 0px 9px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=20px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h3 [36x18] display=block fontSize=12px fontWeight=600 lineHeight=18px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=36.375px height=18px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.note [185x17] display=block fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=185.406px height=16.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.kbd-hint [93x14] display=inline fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(182, 187, 196) border=0px none rgb(182, 187, 196) borderBottom=0px none rgb(182, 187, 196) fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-h [534x19] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px 5px fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=534px height=19px alignItems=flow-end fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.tl-scale [244x13] display=block fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=244px height=13px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.r [58x10] display=block fontSize=9.5px fontWeight=500 lineHeight=9.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=58px height=9.5px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl [534x351] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=351px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-row.on.open [534x34] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=5px borderBottom=1px solid rgb(229, 233, 228) width=534px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-name [196x19] display=flex gap=6px fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=196px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.tl-pad [12x12] display=block fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=12px height=12px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.nm [50x19] display=block fontSize=12.5px fontWeight=500 lineHeight=18.75px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=50px height=18.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.svc [36x14] display=block padding=2px 4px fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(241, 243, 246) borderRadius=3px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=35.5px height=14px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-track [244x18] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=244px height=18px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
i.tl-bar [42x7] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=42.125px height=7px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-ms [58x16] display=block fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=58px height=15.75px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-row.open [534x34] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=5px borderBottom=1px solid rgb(229, 233, 228) width=534px height=34px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-ms.hi [58x16] display=block fontSize=10.5px fontWeight=600 lineHeight=15.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=58px height=15.75px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.tl-kids [534x120] display=grid gridTemplateColumns=534px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=534px height=120px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.tl-sub [534x30] display=grid gridTemplateColumns=196px 244px 58px gap=10px padding=0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=534px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.r [87x26] display=flex gap=6px margin=0px 0px 0px 222.359px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=87px height=26px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.funnel [534x73] display=grid gridTemplateColumns=133px 133px 133px 133px margin=0px 0px 20px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=72.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.fn [133x71] display=block padding=13px 16px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=133px height=70.9375px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.u [10x12] display=inline margin=0px 0px 0px 4px fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.hits [534x262] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=262px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hits-h [532x30] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=10.5px fontWeight=400 lineHeight=15.75px color=rgb(120, 132, 138) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=532px height=30px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hit-row [532x46] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=532px height=46px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.hit-n [26x13] display=block fontSize=11px fontWeight=400 color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=26px height=13px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
span.hit-doc [154x35] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=154px height=34.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.sc [72x23] display=flex flexDirection=column gap=3px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=72px height=22.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.hit-row.off [532x46] display=grid gridTemplateColumns=26px 154px 72px 72px 72px 72px gap=8px padding=0px 12px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=532px height=46px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.tagdrop [28x15] display=inline-block padding=0px 3px margin=0px 0px 0px 5px fontSize=10px fontWeight=400 lineHeight=13px color=rgb(120, 132, 138) borderRadius=3px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=28px height=15px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.ans [534x140] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=534px height=139.578px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
p [504x66] display=block fontSize=13px fontWeight=400 lineHeight=22.1px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=504px height=66.2812px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.ref [14x14] display=inline-block padding=0px 3px margin=0px 1px fontSize=9.5px fontWeight=500 lineHeight=13px color=rgb(89, 101, 107) borderRadius=3px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=14px height=14px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.ans-f [504x38] display=flex gap=5px padding=10px 0px 0px margin=9px 0px 0px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) backgroundColor=rgb(252, 252, 253) borderRadius=7px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=504px height=38.2969px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.ans-s [170x26] display=flex gap=6px padding=6px 11px margin=0px 0px 0px 208.281px fontSize=11px fontWeight=400 lineHeight=14.3px color=rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=169.719px height=26.2969px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
aside#insp.insp [340x808] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderBottom=0px none rgb(32, 42, 48) width=340px height=808px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.insp-h [329x68] display=block padding=14px 16px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=1px solid rgb(229, 233, 228) width=329px height=67.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.t [297x19] display=flex gap=7px fontSize=12.5px fontWeight=600 lineHeight=18.75px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=297px height=18.75px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.ichip [23x18] display=flex gap=4px padding=0px 5px fontSize=10px fontWeight=600 lineHeight=15px color=rgb(43, 122, 106) backgroundColor=rgba(43, 122, 106, 0.1) borderRadius=3px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=22.5469px height=18px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.i-sec [329x147] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=329px height=146.578px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
h4 [301x15] display=flex gap=6px margin=0px 0px 7px fontSize=10px fontWeight=500 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=301px height=15px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.iv [301x26] display=grid gridTemplateColumns=70px 223px gap=8px padding=2.5px 0px fontSize=12.5px fontWeight=400 lineHeight=20px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=25.5938px alignItems=baseline fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.k [70x18] display=block fontSize=11px fontWeight=400 lineHeight=17.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=70px height=17.5938px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.v.mono [223x17] display=block fontSize=10.5px fontWeight=400 lineHeight=16.8px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=223px height=16.7969px fontFamily=ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace
div.costbar [301x6] display=flex gap=1.5px margin=3px 0px 8px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=2px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
div.costleg [301x34] display=flex gap=4px 11px fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=301px height=34px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
u [6x6] display=block fontSize=10px fontWeight=400 lineHeight=15px color=rgb(120, 132, 138) backgroundColor=rgb(23, 107, 117) borderRadius=1.5px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=6px height=6px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.io [301x48] display=block fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) borderRadius=5px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=301px height=48.3906px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.io-n [60x14] display=block margin=0px 0px 0px 6px fontSize=9.5px fontWeight=400 lineHeight=14.25px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=60.2344px height=14.25px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
button.cp [25x16] display=block padding=0px 2px margin=0px 0px 0px 176.562px fontSize=10.5px fontWeight=500 lineHeight=15.75px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=25px height=15.75px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
pre [301x260] display=block padding=9px 10px fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(89, 101, 107) backgroundColor=rgb(247, 248, 250) borderRadius=6px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=301px height=260px fontFamily=monospace whiteSpace=pre-wrap
i.jk [32x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(141, 63, 109) border=0px none rgb(141, 63, 109) borderBottom=0px none rgb(141, 63, 109) fontFamily=monospace whiteSpace=pre-wrap
i.js [53x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(56, 118, 74) border=0px none rgb(56, 118, 74) borderBottom=0px none rgb(56, 118, 74) fontFamily=monospace whiteSpace=pre-wrap
i.jn [16x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(23, 107, 117) border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) fontFamily=monospace whiteSpace=pre-wrap
i.jb [21x10] display=inline fontSize=10.5px fontWeight=400 lineHeight=17.325px color=rgb(154, 100, 0) border=0px none rgb(154, 100, 0) borderBottom=0px none rgb(154, 100, 0) fontFamily=monospace whiteSpace=pre-wrap
div.insp-foot [329x43] display=flex gap=8px padding=8px 14px fontSize=14px fontWeight=400 lineHeight=21px color=rgb(32, 42, 48) backgroundColor=rgb(252, 252, 253) borderBottom=0px none rgb(32, 42, 48) width=329px height=43px alignItems=center fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
span.pos [31x17] display=block margin=0px 53.2188px fontSize=11px fontWeight=400 lineHeight=16.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=30.5625px height=16.5px fontFamily=system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "HarmonyOS Sans SC", "Microsoft YaHei", sans-serif
```

