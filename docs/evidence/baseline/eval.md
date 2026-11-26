# eval 模块样式基线（koreai-app.html 1440x900 实测）

来源：C:/Users/123/WorkBuddy/2026-11-13-00-32-07/koreai-app.html；完整数据 docs/evidence/console-baseline.json；色值 token 见 apps/client/src/styles/theme.css。

## eval-shell 结构
```
div.app
  aside.sidenav
    div.skc-back
      button
        span
    div.brand
      span.wmark
        span.wm-a
        span.wm-b
      span.bsub
    nav#tnav.tnav
      button.on
      button
      button
      button
  main#content.content.pagein
    div.subtabs
      button.on
      button
      button
        span.cnt
    div.wrap
      div.phead
        div
          h1
        div.hact
          button.btn.primary
      section.vcard
        div.vhead
          div.vt
          div.vnow
        div.vplot
          div.vg
          div.vg
          div.vg
          div.vg
          div.vg
          button.vpt.edge-l
          button.vpt
          button.vpt
          button.vpt
          button.vpt
          button.vpt.flip
          button.vpt.now.flip.edge-r
        div.vfoot
          span
          span
          span
          span
          button.link
      div.dcols
        section.block
          div.bhead
          div.tblwrap
        aside.block
          div.bhead
          div.costlist
          div.bhead
          div.vmini
```

## eval-shell computed style（按 tag+class 去重）
```
div.app [1416x808] display=grid gridTemplateColumns=226px 1190px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1416px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
aside.sidenav [226x808] display=flex flexDirection=column padding=0px 10px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderBottom=0px none rgb(32, 42, 48) width=226px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.skc-back [205x46] display=block padding=10px 0px 4px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=205px height=46px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button [205x32] display=flex gap=7px padding=0px 9px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=8px border=1px solid rgba(0, 0, 0, 0) borderBottom=1px solid rgba(0, 0, 0, 0) width=205px height=32px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span [50x19] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=50px height=19.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.brand [205x43] display=flex gap=9px padding=10px 9px 14px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=205px height=42.5px alignItems=baseline fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.wmark [51x18] display=flex fontSize=18px fontWeight=600 lineHeight=18px color=rgb(45, 58, 61) border=0px none rgb(45, 58, 61) borderBottom=0px none rgb(45, 58, 61) width=51.4375px height=18px alignItems=center fontFamily="Segoe UI Variable Display", Inter, "SF Pro Display", system-ui, -apple-system, "Segoe UI", "PingFang SC", sans-serif whiteSpace=nowrap
span.wm-a [51x18] display=block fontSize=18px fontWeight=600 lineHeight=18px color=rgb(45, 58, 61) border=0px none rgb(45, 58, 61) borderBottom=0px none rgb(45, 58, 61) width=51.4375px height=18px fontFamily="Segoe UI Variable Display", Inter, "SF Pro Display", system-ui, -apple-system, "Segoe UI", "PingFang SC", sans-serif whiteSpace=nowrap
span.bsub [35x12] display=block margin=3px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=11.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=35.2031px height=11.5px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
nav#tnav.tnav [205x139] display=flex flexDirection=column gap=1px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=205px height=139px alignItems=stretch fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.on [205x34] display=flex padding=0px 9px fontSize=13px fontWeight=550 lineHeight=20.15px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.09) borderRadius=8px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=205px height=34px alignItems=center justifyContent=flow-start fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
main#content.content.pagein [1190x808] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1190px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.subtabs [1080x46] display=flex gap=2px padding=14px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=46px maxWidth=1080px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.cnt [16x16] display=inline-block margin=0px 0px 0px 5px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderRadius=999px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=16px height=16px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.wrap [1080x829] display=block padding=26px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=828.812px maxWidth=1080px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.phead [1016x36] display=flex gap=20px margin=0px 0px 22px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=36px alignItems=flow-end justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div [47x36] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=47.1406px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h1 [47x30] display=block margin=6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=47.1406px height=30px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.hact [94x31] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=93.7969px height=31px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn.primary [94x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=93.7969px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
section.vcard [1016x392] display=block padding=18px 20px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=14px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=1016px height=391.781px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vhead [974x45] display=flex gap=16px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=974px height=45.1875px alignItems=flow-start justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vt [74x23] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=74.2656px height=23.25px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h2 [74x23] display=block fontSize=15px fontWeight=600 lineHeight=23.25px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=74.2656px height=23.25px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vnow [64x45] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=63.7969px height=45.1875px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
b [51x36] display=inline fontSize=27px fontWeight=650 lineHeight=27px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
em [64x11] display=block margin=5px 0px 0px fontSize=10.5px fontWeight=500 lineHeight=10.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=63.7969px height=10.5px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.vplot [918x232] display=block margin=22px 28px 30px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=918px height=232px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vg [918x1] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(229, 233, 228) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=918px height=1px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.edge-l [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
i [7x7] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=50% border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=7px height=7px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.vtip [118x48] display=flex flexDirection=column gap=2px padding=6px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) boxShadow=rgba(32, 42, 48, 0.1) 0px 5px 16px 0px width=118.156px height=47.8594px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.vlab [12x10] display=block fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=11.7188px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
button.vpt [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.flip [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.now.flip.edge-r [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vfoot [974x31] display=flex gap=14px padding=11px 0px 0px fontSize=11px fontWeight=400 lineHeight=17.05px color=rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=974px height=30.5938px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.link [89x19] display=flex gap=4px margin=0px 0px 0px 616.438px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(23, 107, 117) border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=89px height=18.5938px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.dcols [1016x339] display=grid gridTemplateColumns=570.094px 431.891px gap=14px margin=14px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
section.block [570x339] display=block padding=13px 14px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=570.094px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bhead [540x20] display=flex gap=12px margin=0px 0px 8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=540.094px height=20.1406px alignItems=baseline justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tblwrap [540x207] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=540.094px height=207px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
table.tbl [538x205] display=table fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=538.094px height=205px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
thead [538x36] display=table-header-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr [538x36] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
th [95x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=94.8594px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.r [87x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=87.2344px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
tbody [538x168] display=table-row-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=168px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr.click [538x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
td.id [95x42] display=table-cell padding=0px 11px fontSize=13px fontWeight=400 color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=94.8594px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.num [87x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=87.2344px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
span.mut [8x16] display=inline fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.r.num [76x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=76.0156px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td [123x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=122.578px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.run [65x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=3px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=64.5px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.r.tiny [70x42] display=table-cell padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=70.1719px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.ok [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(43, 122, 106) backgroundColor=rgba(47, 125, 92, 0.1) borderRadius=3px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.err [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(179, 64, 42) backgroundColor=rgba(179, 64, 42, 0.08) borderRadius=3px border=0px none rgb(179, 64, 42) borderBottom=0px none rgb(179, 64, 42) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
aside.block [432x339] display=block padding=13px 14px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=431.891px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.hint [61x10] display=block fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=61.0156px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.costlist [402x108] display=flex flexDirection=column gap=10px margin=12px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=401.891px height=107.5px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cstrow [402x19] display=grid gridTemplateColumns=68px 255.891px 60px gap=9px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=401.891px height=19.375px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tr [256x6] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) backgroundColor=rgb(238, 240, 244) borderRadius=3px border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=255.891px height=6px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.v [60x14] display=block fontSize=12px fontWeight=400 color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=60px height=14px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.vmini [402x131] display=grid gridTemplateColumns=401.891px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=401.891px height=131.25px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
```

## eval-dash 结构
```
main#content.content.pagein
  div.subtabs
    button.on
    button
    button
      span.cnt
  div.wrap
    div.phead
      div
        h1
      div.hact
        button.btn.primary
    section.vcard
      div.vhead
        div.vt
          h2
        div.vnow
          b
          span
          em
      div.vplot
        div.vg
          span
        div.vg
          span
        div.vg
          span
        div.vg
          span
        div.vg
          span
        button.vpt.edge-l
          i
          span.vtip
          span.vlab
        button.vpt
          i
          span.vtip
          span.vlab
        button.vpt
          i
          span.vtip
          span.vlab
        button.vpt
          i
          span.vtip
          span.vlab
        button.vpt
          i
          span.vtip
          span.vlab
        button.vpt.flip
          i
          span.vtip
          span.vlab
        button.vpt.now.flip.edge-r
          i
          span.vtip
          span.vlab
      div.vfoot
        span
        span
        span
        span
        button.link
    div.dcols
      section.block
        div.bhead
          h2
          button.link
        div.tblwrap
          table.tbl
      aside.block
        div.bhead
          h2
          span.hint
        div.costlist
          div.cstrow
          div.cstrow
          div.cstrow
          div.cstrow
        div.bhead
          h2
          span.hint
        div.vmini
          div
          div
          div
          div
```

## eval-dash computed style（按 tag+class 去重）
```
main#content.content.pagein [1190x808] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1190px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.subtabs [1080x46] display=flex gap=2px padding=14px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=46px maxWidth=1080px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.on [47x32] display=block padding=0px 11px fontSize=12.5px fontWeight=600 lineHeight=19.375px color=rgb(32, 42, 48) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=47px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button [47x32] display=block padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=8px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=47px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.cnt [16x16] display=inline-block margin=0px 0px 0px 5px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderRadius=999px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=16px height=16px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.wrap [1080x829] display=block padding=26px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=828.812px maxWidth=1080px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.phead [1016x36] display=flex gap=20px margin=0px 0px 22px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=36px alignItems=flow-end justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div [47x36] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=47.1406px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h1 [47x30] display=block margin=6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=47.1406px height=30px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.hact [94x31] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=93.7969px height=31px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn.primary [94x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=93.7969px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
section.vcard [1016x392] display=block padding=18px 20px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=14px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=1016px height=391.781px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vhead [974x45] display=flex gap=16px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=974px height=45.1875px alignItems=flow-start justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vt [74x23] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=74.2656px height=23.25px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h2 [74x23] display=block fontSize=15px fontWeight=600 lineHeight=23.25px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=74.2656px height=23.25px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vnow [64x45] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=63.7969px height=45.1875px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
b [51x36] display=inline fontSize=27px fontWeight=650 lineHeight=27px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span [11x17] display=inline margin=0px 0px 0px 2px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
em [64x11] display=block margin=5px 0px 0px fontSize=10.5px fontWeight=500 lineHeight=10.5px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=63.7969px height=10.5px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.vplot [918x232] display=block margin=22px 28px 30px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=918px height=232px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vg [918x1] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(229, 233, 228) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=918px height=1px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.edge-l [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
i [7x7] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=50% border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=7px height=7px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.vtip [118x48] display=flex flexDirection=column gap=2px padding=6px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) boxShadow=rgba(32, 42, 48, 0.1) 0px 5px 16px 0px width=118.156px height=47.8594px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.vlab [12x10] display=block fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=11.7188px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
button.vpt [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.flip [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.vpt.now.flip.edge-r [24x24] display=grid gridTemplateColumns=24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=24px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.vfoot [974x31] display=flex gap=14px padding=11px 0px 0px fontSize=11px fontWeight=400 lineHeight=17.05px color=rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=974px height=30.5938px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.link [89x19] display=flex gap=4px margin=0px 0px 0px 616.438px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(23, 107, 117) border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=89px height=18.5938px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.dcols [1016x339] display=grid gridTemplateColumns=570.094px 431.891px gap=14px margin=14px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
section.block [570x339] display=block padding=13px 14px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=570.094px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bhead [540x20] display=flex gap=12px margin=0px 0px 8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=540.094px height=20.1406px alignItems=baseline justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tblwrap [540x207] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=540.094px height=207px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
table.tbl [538x205] display=table fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=538.094px height=205px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
thead [538x36] display=table-header-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr [538x36] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
th [95x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=94.8594px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.r [87x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=87.2344px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
tbody [538x168] display=table-row-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=168px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr.click [538x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=538.094px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
td.id [95x42] display=table-cell padding=0px 11px fontSize=13px fontWeight=400 color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=94.8594px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.num [87x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=87.2344px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
span.mut [8x16] display=inline fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.r.num [76x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=76.0156px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td [123x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=122.578px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.run [65x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=3px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=64.5px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.r.tiny [70x42] display=table-cell padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=70.1719px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.ok [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(43, 122, 106) backgroundColor=rgba(47, 125, 92, 0.1) borderRadius=3px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.err [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(179, 64, 42) backgroundColor=rgba(179, 64, 42, 0.08) borderRadius=3px border=0px none rgb(179, 64, 42) borderBottom=0px none rgb(179, 64, 42) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
aside.block [432x339] display=block padding=13px 14px 9px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=431.891px height=339.031px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.hint [61x10] display=block fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=61.0156px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.costlist [402x108] display=flex flexDirection=column gap=10px margin=12px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=401.891px height=107.5px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cstrow [402x19] display=grid gridTemplateColumns=68px 255.891px 60px gap=9px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=401.891px height=19.375px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tr [256x6] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) backgroundColor=rgb(238, 240, 244) borderRadius=3px border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=255.891px height=6px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.v [60x14] display=block fontSize=12px fontWeight=400 color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=60px height=14px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.vmini [402x131] display=grid gridTemplateColumns=401.891px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=401.891px height=131.25px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
```

## eval-tasks 结构
```
main#content.content.pagein
  div.subtabs
    button.on
      span.cnt
    button
    button
      span.cnt
  div.wrap
    div.phead
      div
        h1
        div.sub
      div.hact
        button.btn
        button.btn.primary
    div.chips
      button.chip.on
        span.c
      button.chip
        span.c
      button.chip
        span.c
      button.chip
        span.c
      button.chip
        span.c
      div
    div.tblwrap
      table.tbl
        thead
          tr
        tbody
          tr.click.sel
          tr.click
          tr.click
          tr.click
          tr.click
          tr.click
    div.footrow
      span
    section.block
      div.bhead
        h2
      div.slots
        div.slot
          div.slot-h
          div.slot-b
          div.slot-f
        div.slot.idle
          div.slot-h
          div.idlemsg
          div.slot-f
```

## eval-tasks computed style（按 tag+class 去重）
```
main#content.content.pagein [1190x808] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1190px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.subtabs [1080x46] display=flex gap=2px padding=14px 32px 0px margin=0px 55px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=46px maxWidth=1080px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.on [93x32] display=block padding=0px 11px fontSize=12.5px fontWeight=600 lineHeight=19.375px color=rgb(32, 42, 48) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=93px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.cnt [16x16] display=inline-block margin=0px 0px 0px 5px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderRadius=999px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=16px height=16px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
button [47x32] display=block padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=8px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=47px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.wrap [1080x667] display=block padding=26px 32px 0px margin=0px 55px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=666.625px maxWidth=1080px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.phead [1016x61] display=flex gap=20px margin=0px 0px 22px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=61.375px alignItems=flow-end justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div [94x61] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=94.2812px height=61.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h1 [94x30] display=block margin=6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=94.2812px height=30px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.sub [94x19] display=block margin=6px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=94.2812px height=19.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.hact [199x31] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=198.797px height=31px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn [97x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=97px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
button.btn.primary [94x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=93.7969px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.chips [1016x28] display=flex gap=6px margin=0px 0px 10px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=28px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.chip.on [61x28] display=flex gap=6px padding=0px 10px fontSize=13px fontWeight=600 lineHeight=20.15px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=5px border=1px solid rgb(32, 42, 48) borderBottom=1px solid rgb(32, 42, 48) width=61.0312px height=28px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.c [7x14] display=block fontSize=12px fontWeight=400 color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=7.03125px height=14px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
button.chip [74x28] display=flex gap=6px padding=0px 10px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=5px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=74.0312px height=28px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tblwrap [1016x291] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=1016px height=291px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
table.tbl [1014x289] display=table fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=1014px height=289px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
thead [1014x36] display=table-header-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=1014px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr [1014x36] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=1014px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
th [99x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=99.4531px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.r [91x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=91.4688px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
tbody [1014x252] display=table-row-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=1014px height=252px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr.click.sel [1014x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) backgroundColor=rgba(23, 107, 117, 0.08) borderBottom=0px none rgb(229, 233, 228) width=1014px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
td.id [99x42] display=table-cell padding=0px 11px fontSize=13px fontWeight=400 color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=99.4531px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.mono [64x42] display=table-cell padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=64.1875px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td [129x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=128.531px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.run [65x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=3px border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=64.5px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
i [5x5] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(23, 107, 117) backgroundColor=rgb(23, 107, 117) borderRadius=50% border=0px none rgb(23, 107, 117) borderBottom=0px none rgb(23, 107, 117) width=5px height=5px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.cellprog [120x15] display=flex gap=8px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=120px height=15px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.bar [52x3] display=block fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) backgroundColor=rgb(243, 243, 239) borderRadius=2px border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=52px height=3px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span [30x15] display=block fontSize=12.5px fontWeight=400 color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=30px height=15px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.r.num [91x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=91.4688px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
span.mut [8x16] display=inline fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.r.tiny [115x42] display=table-cell padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=115.031px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.r [58x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=58.0156px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
tr.click [1014x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=1014px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.st.ok [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(43, 122, 106) backgroundColor=rgba(47, 125, 92, 0.1) borderRadius=3px border=0px none rgb(43, 122, 106) borderBottom=0px none rgb(43, 122, 106) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.bar.ok [52x3] display=block fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) backgroundColor=rgb(243, 243, 239) borderRadius=2px border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=52px height=3px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.err [52x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(179, 64, 42) backgroundColor=rgba(179, 64, 42, 0.08) borderRadius=3px border=0px none rgb(179, 64, 42) borderBottom=0px none rgb(179, 64, 42) width=52px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.bar.err [52x3] display=block fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) backgroundColor=rgb(243, 243, 239) borderRadius=2px border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=52px height=3px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.st.mute [65x22] display=inline-flex gap=6px padding=0px 8px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) backgroundColor=rgb(238, 241, 245) borderRadius=3px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=64.5px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.footrow [1016x28] display=flex padding=9px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=1016px height=28.375px alignItems=center justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
section.block [1016x170] display=block padding=16px 0px 0px margin=30px 0px 26px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=169.875px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bhead [1016x20] display=flex gap=12px margin=0px 0px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=20.1406px alignItems=baseline justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h2 [39x20] display=block fontSize=13px fontWeight=650 lineHeight=20.15px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=39.2031px height=20.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.slots [1016x121] display=grid gridTemplateColumns=502px 502px gap=12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=120.734px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.slot [502x121] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=502px height=120.734px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.slot-h [472x22] display=flex gap=7px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=472px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.mono [44x19] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=43.9531px height=19.375px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.slot-b [472x22] display=flex gap=12px margin=11px 0px 7px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=472px height=21.6875px alignItems=center justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
b [28x19] display=inline fontSize=14px fontWeight=600 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bigbar [377x5] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(232, 235, 241) borderRadius=3px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=377.359px height=5px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.slot-f [472x19] display=flex margin=7px 0px 0px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=472px height=18.5938px justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.slot.idle [502x121] display=block padding=12px 14px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderRadius=8px border=1px dashed rgb(229, 233, 228) borderBottom=1px dashed rgb(229, 233, 228) width=502px height=120.734px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.idlemsg [472x20] display=block margin=16px 0px 18px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=472px height=20.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
```

## eval-config 结构
```
main#content.content.pagein
  div.subtabs
    button.on
    button
    button
  div.wrap
    div.phead
      div
        h1
        div.sub
      div.hact
        button.btn
        button.btn.primary
    div.notice
      span
      span.sp
      button.btn.sm
    div.presets
      button.pcard.on
        div.pt
          b
          span.tag.acc
        div.pm
        div.px
          span
          span
      button.pcard
        div.pt
          b
          span.tag
        div.pm
        div.px
          span
          span
      button.pcard
        div.pt
          b
          span.tag
        div.pm
        div.px
          span
          span
    div.cfgcols
      div
        div.cgroup
          button.cgroup-h
          div.cgroup-b
        div.cgroup
          button.cgroup-h
          div.cgroup-b
        div.cgroup
          button.cgroup-h
          div.cgroup-b
        div.cgroup
          button.cgroup-h
          div.cgroup-b
      aside
        div.bhead
          h2
          span.hint
        div.verlist
          div.ver.cur
          div.ver
          div.ver
```

## eval-config computed style（按 tag+class 去重）
```
main#content.content.pagein [1190x808] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1190px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.subtabs [1080x46] display=flex gap=2px padding=14px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=46px maxWidth=1080px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.on [72x32] display=block padding=0px 11px fontSize=12.5px fontWeight=600 lineHeight=19.375px color=rgb(32, 42, 48) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=72px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button [72x32] display=block padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=8px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=72px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.wrap [1080x1019] display=block padding=26px 32px 0px margin=0px 50px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=1018.75px maxWidth=1080px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.phead [1016x61] display=flex gap=20px margin=0px 0px 22px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=61.375px alignItems=flow-end justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div [207x61] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=206.656px height=61.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h1 [207x30] display=block margin=6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=206.656px height=30px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.sub [207x19] display=block margin=6px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=206.656px height=19.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.hact [211x31] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=211.297px height=31px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn [110x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=109.5px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
button.btn.primary [94x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(255, 255, 255) backgroundColor=rgb(23, 107, 117) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=93.7969px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.notice [1016x48] display=flex gap=10px padding=9px 12px margin=0px 0px 16px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(122, 79, 0) backgroundColor=rgba(184, 135, 58, 0.12) borderRadius=5px border=1px solid rgba(154, 100, 0, 0.25) borderBottom=1px solid rgba(154, 100, 0, 0.25) width=1016px height=48px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span [468x20] display=block fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(122, 79, 0) border=0px none rgb(122, 79, 0) borderBottom=0px none rgb(122, 79, 0) width=468.234px height=20.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.sp [380x0] display=block fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(122, 79, 0) border=0px none rgb(122, 79, 0) borderBottom=0px none rgb(122, 79, 0) width=379.766px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn.sm [98x28] display=flex gap=6px padding=0px 9px fontSize=13px fontWeight=500 lineHeight=20.15px color=rgb(122, 79, 0) borderRadius=8px border=1px solid rgba(154, 100, 0, 0.3) borderBottom=1px solid rgba(154, 100, 0, 0.3) width=98px height=28px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.presets [1016x97] display=grid gridTemplateColumns=332px 332px 332px gap=10px margin=0px 0px 24px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=96.8125px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.pcard.on [332x97] display=block padding=12px 13px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) boxShadow=rgb(23, 107, 117) 0px 0px 0px 1px inset width=332px height=96.8125px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.pt [304x24] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=304px height=24px alignItems=center justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
b [62x21] display=block fontSize=13.5px fontWeight=600 lineHeight=20.925px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=61.8281px height=20.9219px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.tag.acc [43x24] display=flex padding=0px 9px fontSize=11.5px fontWeight=400 lineHeight=17.825px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=999px border=1px solid rgba(23, 107, 117, 0.28) borderBottom=1px solid rgba(23, 107, 117, 0.28) width=43px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.pm [304x14] display=block margin=6px 0px 0px fontSize=12px fontWeight=400 color=rgb(89, 101, 107) border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=304px height=14px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
div.px [304x20] display=flex gap=8px margin=7px 0px 0px fontSize=11.5px fontWeight=400 lineHeight=17.825px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=304px height=19.8125px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.pcard [332x97] display=block padding=12px 13px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=332px height=96.8125px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.tag [66x24] display=flex padding=0px 9px fontSize=11.5px fontWeight=400 lineHeight=17.825px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderRadius=999px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=66px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cfgcols [1016x725] display=grid gridTemplateColumns=698px 288px gap=30px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=724.562px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cgroup [698x219] display=block padding=12px 0px 0px margin=0px 0px 16px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=698px height=219.141px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.cgroup-h [698x26] display=flex gap=8px padding=0px 0px 6px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=698px height=26.1406px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.n [21x19] display=block margin=0px 0px 0px 6px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=21.2812px height=18.5938px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cgroup-b [698x180] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=698px height=180px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.crow [698x36] display=flex gap=10px padding=0px 1px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=1px solid rgb(239, 241, 245) width=698px height=36px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cl [622x21] display=flex gap=7px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) border=0px none rgb(48, 60, 66) borderBottom=0px none rgb(48, 60, 66) width=622.375px height=20.9219px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.cf [64x22] display=flex gap=6px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=63.625px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.val [18x19] display=block padding=1px 4px fontSize=13px fontWeight=400 color=rgb(32, 42, 48) borderRadius=3px border=1px dashed rgba(0, 0, 0, 0) borderBottom=1px dashed rgba(0, 0, 0, 0) width=17.625px height=19px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
span.unit [12x19] display=block fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=12px height=18.5938px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.editico [22x22] display=grid gridTemplateColumns=22px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(120, 132, 138) borderRadius=3px border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=22px height=22px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.toggle.on [34x19] display=block fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=10px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=34px height=19px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
aside [288x725] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=288px height=724.562px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bhead [288x20] display=flex gap=12px margin=0px 0px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=288px height=20.1406px alignItems=baseline justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h2 [26x20] display=block fontSize=13px fontWeight=650 lineHeight=20.15px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=26.1406px height=20.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.hint [38x10] display=block fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=37.5781px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.verlist [288x182] display=flex flexDirection=column fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=288px height=182.062px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.ver.cur [288x64] display=flex gap=10px padding=9px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=288px height=63.5938px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.dot [7x7] display=block margin=6px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(23, 107, 117) borderRadius=50% border=1px solid rgb(23, 107, 117) borderBottom=1px solid rgb(23, 107, 117) width=7px height=7px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tx [271x45] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=271px height=44.5938px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.t1 [271x24] display=flex gap=6px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=271px height=24px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.t2 [271x19] display=block margin=2px 0px 0px fontSize=12px fontWeight=400 lineHeight=18.6px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=271px height=18.5938px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.ver [288x60] display=flex gap=10px padding=9px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=288px height=59.7344px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.rb [35x22] display=block padding=0px 5px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=3px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=35px height=22px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
```

## eval-dataset 结构
```
main#content.content.pagein
  div.subtabs
    button.on
    button
  div.wrap
    div.phead
      div
        h1
      div.hact
        button.btn
    div.cols
      section.block
        div.tblwrap
          table.tbl
        div.footrow
          span
          span
      aside.block
        div.bhead
          h2
          span.hint
        div.kv
          div.k
          div.v
          div.k
          div.v
          div.k
          div.v
```

## eval-dataset computed style（按 tag+class 去重）
```
main#content.content.pagein [1190x808] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1190px height=808px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.subtabs [1080x46] display=flex gap=2px padding=14px 32px 0px margin=0px 55px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(250, 249, 246) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=46px maxWidth=1080px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.on [60x32] display=block padding=0px 11px fontSize=12.5px fontWeight=600 lineHeight=19.375px color=rgb(32, 42, 48) borderRadius=8px border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=59.5px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button [60x32] display=block padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(89, 101, 107) borderRadius=8px border=0px none rgb(89, 101, 107) borderBottom=0px none rgb(89, 101, 107) width=59.5px height=32px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.wrap [1080x301] display=block padding=26px 32px 0px margin=0px 55px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1080px height=301.375px maxWidth=1080px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.phead [1016x36] display=flex gap=20px margin=0px 0px 22px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=36px alignItems=flow-end justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div [71x36] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=70.7188px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h1 [71x30] display=block margin=6px 0px 0px fontSize=24px fontWeight=650 lineHeight=30px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=70.7188px height=30px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.hact [97x31] display=flex gap=8px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=97px height=31px alignItems=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
button.btn [97x31] display=flex gap=6px padding=0px 12px fontSize=12.5px fontWeight=500 lineHeight=19.375px color=rgb(48, 60, 66) backgroundColor=rgb(255, 255, 255) borderRadius=8px border=1px solid rgb(217, 223, 218) borderBottom=1px solid rgb(217, 223, 218) width=97px height=31px alignItems=center justifyContent=center fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
div.cols [1016x217] display=grid gridTemplateColumns=633.844px 352.141px gap=30px margin=0px 0px 26px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=1016px height=217.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
section.block [634x193] display=block margin=24px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=633.844px height=193.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.tblwrap [634x165] display=block fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) backgroundColor=rgb(255, 255, 255) borderRadius=12px border=1px solid rgb(229, 233, 228) borderBottom=1px solid rgb(229, 233, 228) width=633.844px height=165px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
table.tbl [632x163] display=table fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=1px solid rgb(229, 233, 228) width=631.844px height=163px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
thead [632x36] display=table-header-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=631.844px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr [632x36] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=631.844px height=36px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
th [127x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=126.531px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.r [62x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=61.6094px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
th.hide-s [210x36] display=table-cell padding=0px 11px fontSize=10px fontWeight=500 lineHeight=10px color=rgb(120, 132, 138) backgroundColor=rgb(243, 243, 239) borderBottom=1px solid rgb(229, 233, 228) width=210.469px height=36px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
tbody [632x126] display=table-row-group fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=631.844px height=126px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
tr.click.sel [632x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) backgroundColor=rgba(23, 107, 117, 0.08) borderBottom=0px none rgb(229, 233, 228) width=631.844px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
td.mono [127x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=126.531px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
span.tag.acc [43x24] display=inline-flex padding=0px 9px fontSize=11.5px fontWeight=400 lineHeight=17.825px color=rgb(23, 107, 117) backgroundColor=rgba(23, 107, 117, 0.08) borderRadius=999px border=1px solid rgba(23, 107, 117, 0.28) borderBottom=1px solid rgba(23, 107, 117, 0.28) width=43px height=24px alignItems=center fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td [119x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=118.922px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.r.num [62x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=13.5px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=61.6094px height=42px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace whiteSpace=nowrap
td.hide-s [210x42] display=table-cell padding=0px 11px fontSize=13.5px fontWeight=400 lineHeight=20.925px color=rgb(48, 60, 66) borderBottom=1px solid rgb(229, 233, 228) width=210.469px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
span.tiny [126x16] display=inline fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
td.tiny [114x42] display=table-cell padding=0px 11px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) borderBottom=1px solid rgb(229, 233, 228) width=114.312px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif whiteSpace=nowrap
tr.click [632x42] display=table-row fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(32, 42, 48) borderBottom=0px none rgb(229, 233, 228) width=631.844px height=42px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.footrow [634x28] display=flex padding=9px 0px 0px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=633.844px height=28.375px alignItems=center justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span [63x19] display=block fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=62.6094px height=19.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
aside.block [352x193] display=block margin=24px 0px 0px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=352.141px height=193.375px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.bhead [352x20] display=flex gap=12px margin=0px 0px 12px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=352.141px height=20.1406px alignItems=baseline justifyContent=space-between fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
h2 [65x20] display=block fontSize=13px fontWeight=650 lineHeight=20.15px color=rgb(32, 42, 48) border=0px none rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=65.3281px height=20.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
span.hint [12x10] display=block fontSize=10px fontWeight=400 lineHeight=10px color=rgb(120, 132, 138) border=0px none rgb(120, 132, 138) borderBottom=0px none rgb(120, 132, 138) width=11.7188px height=10px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
div.kv [352x118] display=grid gridTemplateColumns=128px 224.141px fontSize=14px fontWeight=400 lineHeight=21.7px color=rgb(32, 42, 48) borderBottom=0px none rgb(32, 42, 48) width=352.141px height=118.422px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.k [128x39] display=block padding=9px 2px fontSize=13px fontWeight=400 lineHeight=20.15px color=rgb(120, 132, 138) borderBottom=1px solid rgb(239, 241, 245) width=128px height=39.1406px fontFamily="Segoe UI Variable Display", "Segoe UI Variable Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif
div.v [224x39] display=block padding=9px 2px fontSize=12.5px fontWeight=400 lineHeight=19.375px color=rgb(48, 60, 66) borderBottom=1px solid rgb(239, 241, 245) width=224.141px height=39.1406px fontFamily="Cascadia Mono", SFMono-Regular, Consolas, "Liberation Mono", monospace
```

