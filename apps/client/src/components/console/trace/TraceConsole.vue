<template>
  <div class="tw grid min-h-0 min-w-0 flex-1 grid-cols-[252px_minmax(0,1fr)]">
    <aside class="runs flex min-h-0 flex-col border-r border-line bg-side" aria-label="运行列表">
      <div class="rh flex h-[42px] items-center gap-2 border-b border-line px-3">
        <label class="ssearch flex h-7 flex-1 items-center gap-1.5 rounded-r2 border border-line bg-panel px-2 focus-within:border-line2">
          <AppIcon name="i-search" class="size-3.5 shrink-0 text-ink4" />
          <input
            v-model="query"
            type="text"
            class="h-full min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink4"
            placeholder="搜索 ID 或问题"
          />
        </label>
      </div>

      <div class="rfilt flex flex-wrap gap-[3px] border-b border-line px-2.5 py-2">
        <button
          v-for="option in TRACE_FILTERS"
          :key="option.key"
          type="button"
          class="rf flex h-6 items-center rounded-full px-2 text-[11.5px] text-ink4 transition-colors hover:bg-sunk hover:text-ink"
          :class="filter === option.key ? 'bg-panel font-semibold text-ink shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
          @click="filter = option.key"
        >
          {{ option.label }}
          <span class="c ml-1 font-mono text-[10px] text-ink4">{{ counts[option.key] }}</span>
        </button>
      </div>

      <div class="runlist min-h-0 flex-1 overflow-auto p-1.5">
        <div v-if="listLoading" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">加载中…</div>
        <div v-else-if="visibleRows.length === 0" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">
          没有匹配的运行
        </div>
        <button
          v-for="row in visibleRows"
          :key="row.runId"
          type="button"
          class="run relative block w-full rounded-r2 px-2.5 py-[9px] text-left transition-colors hover:bg-sunk"
          :class="detailId === row.runId ? 'bg-panel shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
          @click="openRow(row)"
        >
          <div class="l1 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
            <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(row.status)" />
            <span class="id max-w-[120px] truncate font-mono text-[11px] font-medium text-ink">{{ row.runId }}</span>
          </div>
          <div class="l2 mt-1 truncate pl-3 text-[11px] text-ink3">{{ row.query }}</div>
          <div class="l3 mt-1 flex items-center gap-1.5 pl-3 font-mono text-[10px] text-ink4">
            <span>{{ row.modeLabel }}{{ row.think ? ' · 深度思考' : '' }}</span>
            <span class="ml-auto">{{ row.startedAt }}</span>
          </div>
        </button>
      </div>
    </aside>

    <section class="rd grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_340px] overflow-hidden bg-bg">
      <div ref="mainRef" class="rd-main min-h-0 min-w-0 flex-1 overflow-auto px-[22px] pb-11" @scroll="onMainScroll">
        <Empty v-if="detailId === null">
          <EmptyHeader>
            <EmptyTitle>从左侧选择一条运行</EmptyTitle>
            <EmptyDescription>选中后查看链路时间线、检索命中与回答明细</EmptyDescription>
          </EmptyHeader>
        </Empty>

        <div v-else-if="detailLoading" class="py-14 text-center text-sm text-ink4">加载中…</div>

        <template v-else-if="detail">
          <Empty v-if="!detail.hasData">
            <EmptyHeader>
              <EmptyTitle>暂无链路详情</EmptyTitle>
              <EmptyDescription>该运行未登记可查看的状态或负载数据</EmptyDescription>
            </EmptyHeader>
          </Empty>

          <template v-else>
            <div
              ref="headRef"
              class="tr-head sticky top-0 z-[6] -mx-[22px] border-b border-transparent bg-trhead px-[22px] pb-[9px] pt-[15px] transition-colors"
              :class="scrolled ? 'border-line shadow-head' : ''"
            >
              <div class="tr-h flex items-start gap-3">
                <div class="min-w-0">
                  <div class="tr-id flex items-center gap-[7px] font-mono text-[14px] font-medium tracking-[-0.02em] text-ink">
                    <i class="sdot size-[7px] flex-none rounded-full" :class="dotClass(detail.status)" />
                    {{ detail.runId }}
                  </div>
                  <div class="tr-meta mt-[7px] flex flex-wrap items-center gap-[7px] text-[11.5px] tabular-nums text-ink4">
                    <span class="whitespace-nowrap">{{ detail.startedLabel }}</span>
                    <span class="sep2 text-line3">·</span>
                    <b class="font-medium text-ink3">{{ detail.user }}</b>
                    <span class="sep2 text-line3">·</span>
                    <span>{{ detail.ws }}</span>
                    <span class="sep2 text-line3">·</span>
                    <span>{{ detail.model }}</span>
                    <template v-if="detail.stopLabel">
                      <span class="sep2 text-line3">·</span>
                      <span>{{ detail.stopLabel }}</span>
                    </template>
                  </div>
                </div>
                <div class="tr-acts ml-auto flex flex-none gap-1.5">
                  <Button variant="outline" size="sm" @click="copyRunId">
                    <AppIcon name="i-copy" class="size-3" />
                    复制 ID
                  </Button>
                </div>
              </div>
              <div class="tr-q mt-[15px] max-w-[74ch] line-clamp-3 text-sm leading-[1.62] text-ink" :title="detail.question">
                {{ detail.question }}
              </div>
              <div v-if="detail.rewritten" class="tr-rw mt-1 flex items-center gap-1.5 text-[11.5px] text-ink4">
                <span>改写</span>
                <span class="v truncate text-ink3">{{ detail.rewritten }}</span>
              </div>
              <div v-if="detail.error" class="erbar mt-[14px] flex items-center gap-2 rounded-r6 border border-err/20 border-l-2 border-l-err bg-errbg px-3 py-[9px] text-xs text-err">
                <AppIcon name="i-alert" class="size-3.5 flex-none" />
                <b class="font-semibold">{{ detail.error.code }}</b>
                <span>{{ detail.error.message }}</span>
                <span v-if="detail.error.stage" class="r ml-auto whitespace-nowrap text-[11px] opacity-80">{{ detail.error.stage }}</span>
              </div>
            </div>

            <div class="mx sticky z-[5] -mx-[22px] mt-4 grid grid-cols-5 overflow-hidden rounded-r4 border border-line bg-panel shadow-sticky" style="top: var(--trhead-h, 86px)">
              <div v-for="metric in detail.metrics" :key="metric.key" class="mx-i min-w-0 border-r border-line px-3 pb-[2px] pt-[10px] last:border-r-0">
                <div class="k whitespace-nowrap text-[10.5px] text-ink4">{{ metric.label }}</div>
                <div class="v mt-[3px] whitespace-nowrap text-[16px] font-medium leading-[1.2] tracking-[-0.02em] tabular-nums text-ink">{{ metric.value }}</div>
                <div class="s mt-[1px] truncate whitespace-nowrap text-[10.5px] tabular-nums text-ink4">{{ metric.sub }}</div>
              </div>
            </div>

            <div class="sharebar mb-[2px] mt-2 flex h-[6px] gap-[2px]">
              <i
                v-for="(seg, index) in detail.share"
                :key="index"
                class="h-[6px] flex-none rounded-[2px]"
                :class="seg.bad ? 'bg-err' : 'bg-ink3'"
                :style="{ width: `${seg.ratio * 100}%`, opacity: seg.bad ? 0.5 : SHARE_OPACITY[index % SHARE_OPACITY.length] }"
                :title="`${seg.label} ${(seg.ratio * 100).toFixed(1)}%`"
              />
              <i v-if="detail.share.length === 0" class="h-[6px] w-full rounded-[2px] bg-ink3 opacity-20" />
            </div>

            <div class="sec mt-[22px]">
              <div class="sec-h mb-[9px] flex h-5 items-center gap-2">
                <h3 class="text-[12px] font-semibold tracking-[0.01em] text-ink">时间线</h3>
                <span class="note text-[11px] tabular-nums text-ink4">
                  {{ detail.stageCount }} 阶段 · {{ detail.subCount }} 子步骤
                </span>
              </div>
              <div class="tl-h grid grid-cols-[196px_minmax(0,1fr)_58px] gap-[10px] border-b border-line px-2 pb-[5px] text-[9.5px] font-medium uppercase tracking-[0.08em] text-ink4">
                <span>阶段</span>
                <span />
                <span class="r text-right">耗时</span>
              </div>
              <div class="tl border-t border-line">
                <template v-for="span in detail.stages" :key="span.key">
                  <div
                    v-if="span.level === 0"
                    class="tl-row grid h-[34px] cursor-pointer grid-cols-[196px_minmax(0,1fr)_58px] items-center gap-[10px] rounded-r1 border-b border-line px-2 transition-colors hover:bg-sunk"
                    :class="selectedKey === span.key ? 'bg-soft' : ''"
                    role="button"
                    tabindex="0"
                    @click="selectSpan(span.key)"
                  >
                    <div class="tl-name flex min-w-0 items-center gap-1.5 text-[12.5px] text-ink2">
                      <span class="tl-pad h-3 w-3 flex-none" aria-hidden="true" />
                      <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(span.status)" />
                      <span class="nm truncate font-medium text-ink2">{{ span.name }}</span>
                      <span v-if="span.service" class="svc flex-none rounded-[3px] bg-tag px-1 py-[2px] font-mono text-[10px] text-ink4">{{ span.service }}</span>
                    </div>
                    <div class="tl-track relative h-[18px] min-w-0">
                      <span class="absolute inset-x-0 top-1/2 h-px bg-line" />
                      <i
                        class="tl-bar absolute top-[6px] h-[7px] rounded-[2px] bg-accent opacity-85"
                        :class="span.status === 'error' ? 'bg-err' : span.ms === null ? 'bg-line2' : ''"
                        :style="{ left: `${span.leftPct ?? 0}%`, width: `${span.widthPct ?? 0}%` }"
                      />
                    </div>
                    <div class="tl-ms text-right font-mono text-[10.5px] text-ink4" :class="span.hi ? 'font-semibold text-ink' : ''">
                      {{ span.msLabel }}
                    </div>
                  </div>
                  <div
                    v-else
                    class="tl-sub relative grid h-[30px] cursor-pointer grid-cols-[196px_minmax(0,1fr)_58px] items-center gap-[10px] border-b border-line bg-subhead px-2"
                    :class="selectedKey === span.key ? 'bg-soft' : ''"
                    role="button"
                    tabindex="0"
                    @click="selectSpan(span.key)"
                  >
                    <div class="tl-name flex min-w-0 items-center gap-1.5 pl-[22px] text-[12px] text-ink3">
                      <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(span.status)" />
                      <span class="nm truncate">{{ span.name }}</span>
                      <span v-if="span.service" class="svc flex-none rounded-[3px] bg-tag2 px-1 py-[2px] font-mono text-[10px] text-ink4">{{ span.service }}</span>
                    </div>
                    <div class="tl-track relative h-[18px] min-w-0">
                      <span class="absolute inset-x-0 top-1/2 h-px bg-line" />
                      <i
                        class="tl-bar absolute top-[7px] h-[4px] rounded-[2px] bg-ink3 opacity-55"
                        :class="selectedKey === span.key ? 'bg-accent opacity-90' : ''"
                        :style="{ left: `${span.leftPct ?? 0}%`, width: `${span.widthPct ?? 0}%` }"
                      />
                    </div>
                    <div class="tl-ms text-right font-mono text-[10.5px] text-ink4">{{ span.msLabel }}</div>
                  </div>
                </template>
              </div>
            </div>

            <div class="sec mt-[22px]">
              <div class="sec-h mb-[9px] flex h-5 items-center gap-2">
                <h3 class="text-[12px] font-semibold tracking-[0.01em] text-ink">检索质量</h3>
                <span class="note text-[11px] tabular-nums text-ink4">前 {{ detail.hits.length }} 条候选</span>
              </div>
              <div v-if="detail.funnel.length" class="funnel mb-5 grid grid-cols-4 gap-0 overflow-hidden rounded-r4 border border-line bg-panel">
                <div v-for="cell in detail.funnel" :key="cell.key" class="fn relative min-w-0 border-l border-line px-4 pb-[14px] pt-[13px] first:border-l-0">
                  <div class="k whitespace-nowrap text-[10.5px] tracking-[0.02em] text-ink4">{{ cell.label }}</div>
                  <div class="v mt-[3px] font-mono text-[21px] font-semibold leading-[1.2] tracking-[-0.02em] tabular-nums text-ink">
                    {{ cell.value }}<span class="u ml-[4px] font-mono text-[10px] font-normal text-ink4">{{ cell.unit }}</span>
                  </div>
                </div>
              </div>
              <div class="hits overflow-hidden rounded-r2 border border-line bg-panel">
                <div class="hits-h grid h-[30px] grid-cols-[26px_minmax(0,1fr)_72px_72px_72px_72px] items-center gap-2 border-b border-line bg-subhead px-3 text-[10.5px] text-ink4">
                  <span>#</span>
                  <span>片段</span>
                  <span class="text-right">BM25</span>
                  <span class="text-right">向量</span>
                  <span class="text-right">RRF</span>
                  <span class="text-right">CE</span>
                </div>
                <div v-if="detail.hitsEmpty" class="hits-empty px-3 py-[22px] text-center text-[12px] text-ink4">{{ detail.hitsEmptyReason }}</div>
                <div
                  v-for="hit in detail.hits"
                  :key="hit.n"
                  class="hit-row grid h-[46px] cursor-pointer grid-cols-[26px_minmax(0,1fr)_72px_72px_72px_72px] items-center gap-2 overflow-hidden border-b border-line px-3 transition-colors hover:bg-sunk last:border-b-0"
                  :class="hit.kept ? '' : 'opacity-60 hover:opacity-90'"
                  role="button"
                  tabindex="0"
                >
                  <span class="hit-n font-mono text-[11px] text-ink4">{{ hit.n }}</span>
                  <span class="hit-doc min-w-0 overflow-hidden">
                    <b class="block truncate text-[12px] font-medium text-ink">{{ hit.doc }}</b>
                    <span class="mt-[1px] block truncate text-[10.5px] text-ink4">
                      <template v-if="hit.page !== null">p.{{ hit.page }} · </template>{{ hit.section ?? '—' }}
                      <span v-if="hit.drop" class="tagdrop ml-[5px] inline-block whitespace-nowrap rounded-[3px] border border-line2 px-[3px] text-[10px] leading-[13px] text-ink4">{{ hit.drop }}</span>
                    </span>
                  </span>
                  <span v-for="score in hit.scores" :key="score.label" class="sc flex flex-col gap-[3px]">
                    <b class="text-right text-[11px] font-medium tabular-nums" :class="hit.kept ? 'text-ink2' : 'text-ink3'">
                      {{ score.value === null ? '—' : score.value.toFixed(2) }}
                    </b>
                    <i class="relative h-[3px] overflow-hidden rounded-[1.5px] bg-line2">
                      <span class="absolute inset-y-0 left-0 bg-ink3 opacity-62" :style="{ width: `${score.pct ?? 0}%` }" />
                    </i>
                  </span>
                </div>
              </div>
            </div>

            <div class="sec mt-[22px]">
              <div class="sec-h mb-[9px] flex h-5 items-center gap-2">
                <h3 class="text-[12px] font-semibold tracking-[0.01em] text-ink">答案</h3>
                <span class="note text-[11px] tabular-nums text-ink4">{{ detail.answerNote }}</span>
              </div>
              <div v-if="!detail.answerEmpty" class="ans border border-line rounded-r2 bg-panel p-[12px_14px]">
                <p class="text-[13px] leading-[1.7] text-ink2">{{ detail.answer }}</p>
                <div class="ans-f mt-[9px] flex flex-wrap items-center gap-[5px] overflow-hidden rounded-r7 border border-line bg-subhead text-[11px] text-ink4">
                  <span class="flex items-center gap-[6px] px-[11px] py-[6px]">引用</span>
                  <button v-for="n in detail.citedCount" :key="n" type="button" class="ref h-[18px] min-w-[18px] rounded-[3px] bg-chip px-[3px] font-mono text-[10px] text-ink3">{{ n }}</button>
                  <span class="ans-s flex items-center gap-[6px] border-l border-line px-[11px] py-[6px] tabular-nums">
                    {{ detail.keptEvidence }} 条证据<template v-if="detail.stopLabel"> · {{ detail.stopLabel }}</template>
                  </span>
                </div>
              </div>
              <div v-else class="ans empty2 rounded-r2 border border-dashed p-[16px_14px] text-[12.5px] text-ink4">
                {{ detail.status === 'err' ? '本次运行在检索阶段中断，没有生成答案。' : '检索完成后生成答案。' }}
              </div>
            </div>
          </template>
        </template>
      </div>

      <aside v-if="detail && detail.hasData && selectedSlot" class="insp min-h-0 min-w-0 overflow-auto border-l border-line bg-panel">
        <div class="insp-h sticky top-0 z-[2] border-b border-line bg-subhead px-4 py-[14px]">
          <div class="t flex items-center gap-[7px] text-[12.5px] font-semibold text-ink">
            {{ selectedSlot.name }}
            <span class="ichip inline-flex h-[18px] items-center gap-1 rounded-[3px] px-[5px] text-[10px]" :class="chipOf(selectedSlot.insp.status).cls">
              {{ chipOf(selectedSlot.insp.status).label }}
            </span>
          </div>
          <div class="s mt-[4px] flex items-center gap-1.5 truncate font-mono text-[10.5px] text-ink4">{{ selectedSlot.insp.spanId }}</div>
        </div>

        <div class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">时序</h4>
          <div v-for="row in selectedSlot.insp.rows" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">{{ row.k }}</span>
            <span class="v break-words tabular-nums text-ink" :class="row.mono ? 'font-mono text-[10.5px] text-ink2' : ''">{{ row.v }}</span>
          </div>
        </div>

        <div v-if="costSegments.length" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">耗时构成</h4>
          <div class="costbar mb-2 mt-[3px] flex h-[6px] gap-[1.5px] overflow-hidden rounded-[2px]">
            <i v-for="(seg, index) in costSegments" :key="index" class="h-full flex-none bg-accent" :style="{ flex: seg.ms, opacity: SHARE_OPACITY[index % SHARE_OPACITY.length] }" />
          </div>
          <div class="costleg flex flex-wrap gap-[4px_11px] text-[10px] tabular-nums text-ink4">
            <span v-for="(seg, index) in costSegments" :key="index" class="flex items-center gap-1 whitespace-nowrap">
              <u class="block size-[6px] rounded-[1.5px] bg-accent" />
              {{ seg.label }} {{ seg.pct }}%
            </span>
          </div>
        </div>

        <div v-if="selectedSlot.insp.params.length" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
            参数<span v-if="selectedSlot.insp.params.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.params.length }} 项 · 滚动</span>
          </h4>
          <div class="io max-h-[176px] overflow-auto overscroll-contain">
            <div v-for="row in selectedSlot.insp.params" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
              <span class="k text-[11px] text-ink4">{{ row.k }}</span>
              <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
            </div>
          </div>
        </div>

        <div v-if="selectedSlot.insp.input.length" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
            输入<span v-if="selectedSlot.insp.input.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.input.length }} 项 · 滚动</span>
          </h4>
          <div class="io max-h-[176px] overflow-auto overscroll-contain">
            <div v-for="row in selectedSlot.insp.input" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
              <span class="k text-[11px] text-ink4">{{ row.k }}</span>
              <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
            </div>
          </div>
        </div>

        <div v-if="selectedSlot.insp.output.length" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
            输出<span v-if="selectedSlot.insp.output.length > 6" class="io-n font-normal normal-case text-ink4">{{ selectedSlot.insp.output.length }} 项 · 滚动</span>
          </h4>
          <div class="io max-h-[176px] overflow-auto overscroll-contain">
            <div v-for="row in selectedSlot.insp.output" :key="row.k" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
              <span class="k text-[11px] text-ink4">{{ row.k }}</span>
              <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ row.v }}</span>
            </div>
          </div>
        </div>

        <div v-if="selectedSlot.insp.error" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">错误</h4>
          <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">code</span>
            <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ selectedSlot.insp.error.code }}</span>
          </div>
          <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">message</span>
            <span class="v break-words text-ink">{{ selectedSlot.insp.error.message }}</span>
          </div>
        </div>

        <div class="i-sec border-b border-line px-[14px] py-3 last:border-b-0 last:pb-[26px]">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
            载荷<span class="io-n font-normal normal-case text-ink4">span payload</span>
          </h4>
          <pre class="max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-r6 border border-line bg-codebg p-[9px_10px] text-[10.5px] leading-[1.65] text-ink3">
            <span v-for="(token, index) in payloadTokens" :key="index" :class="tokenClass(token.kind)">{{ token.text }}</span>
          </pre>
        </div>

        <div class="insp-foot sticky bottom-0 z-[3] flex items-center gap-2 border-t border-line bg-subhead px-[14px] py-2">
          <Button variant="outline" size="sm" :disabled="selectedIndex <= 0" @click="navInsp(-1)">
            <AppIcon name="i-chev" class="size-3 rotate-180" />
            上一个
          </Button>
          <span class="pos m-auto text-[11px] tabular-nums text-ink4">{{ selectedIndex + 1 }} / {{ detail.inspSlots.length }}</span>
          <Button variant="outline" size="sm" :disabled="selectedIndex >= detail.inspSlots.length - 1" @click="navInsp(1)">
            下一个
            <AppIcon name="i-chev" class="size-3" />
          </Button>
        </div>
      </aside>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { fetchRunDetail, fetchRuns } from '@/api/runs'
import { useToast } from '@/composables/use-toast'
import { useModuleNav } from '@/modules/module-nav'
import {
  TRACE_FILTERS,
  countByStatus,
  filterRows,
  jsonTokens,
  summarizeRow,
  summarizeTraceDetail,
  type JsonTokenKind,
  type TraceDetailModel,
  type TraceFilterKey,
  type TraceRow,
} from './trace-view'

type TraceSection = 'list' | 'detail'

const { detailId, open } = useModuleNav<TraceSection>('list')
const { push } = useToast()

const rows = ref<TraceRow[]>([])
const listLoading = ref(true)
const query = ref('')
const filter = ref<TraceFilterKey>('all')

const counts = computed(() => countByStatus(rows.value))
const visibleRows = computed(() => filterRows(rows.value, filter.value, query.value))

const detail = ref<TraceDetailModel | null>(null)
const detailLoading = ref(false)
const selectedKey = ref<string | null>(null)
const scrolled = ref(false)
const mainRef = ref<HTMLElement | null>(null)
const headRef = ref<HTMLElement | null>(null)

const SHARE_OPACITY = [0.92, 0.74, 0.58, 0.44, 0.32]

const selectedSlot = computed(() => {
  const slots = detail.value?.inspSlots ?? []
  return slots.find((slot) => slot.key === selectedKey.value) ?? slots[0] ?? null
})

const selectedIndex = computed(() => {
  const slots = detail.value?.inspSlots ?? []
  const index = slots.findIndex((slot) => slot.key === selectedKey.value)
  return index < 0 ? 0 : index
})

const costSegments = computed(() => {
  const top = (detail.value?.stages ?? []).filter((span) => span.level === 0)
  const total = top.reduce((sum, span) => sum + (span.ms ?? 0), 0)
  return top
    .filter((span) => (span.ms ?? 0) > 0)
    .map((span) => ({
      label: span.name,
      ms: span.ms ?? 0,
      pct: total > 0 ? Math.round(((span.ms ?? 0) / total) * 100) : 0,
    }))
})

const payloadTokens = computed(() => (selectedSlot.value ? jsonTokens(selectedSlot.value.insp.payloadText) : []))

async function loadRuns() {
  const result = await fetchRuns()
  listLoading.value = false
  rows.value = result.ok ? result.runs.map(summarizeRow) : []
}

async function loadDetail(id: string) {
  detailLoading.value = true
  detail.value = null
  const result = await fetchRunDetail(id)
  detailLoading.value = false
  detail.value = summarizeTraceDetail(id, result)
  selectedKey.value = detail.value.inspSlots[0]?.key ?? null
  await nextTick()
  mainRef.value?.scrollTo({ top: 0 })
  scrolled.value = false
  await measureHead()
}

watch(
  detailId,
  (id) => {
    if (id === null) {
      detail.value = null
      selectedKey.value = null
      return
    }
    void loadDetail(id)
  },
  { immediate: true },
)

async function measureHead() {
  await nextTick()
  if (mainRef.value && headRef.value) {
    mainRef.value.style.setProperty('--trhead-h', `${headRef.value.offsetHeight}px`)
  }
}

function onMainScroll() {
  scrolled.value = (mainRef.value?.scrollTop ?? 0) > 0
}

function openRow(row: TraceRow) {
  open('detail', row.runId)
}

function selectSpan(key: string) {
  selectedKey.value = key
}

async function copyRunId() {
  if (!detail.value) return
  await navigator.clipboard.writeText(detail.value.runId)
  push('已复制运行 ID')
}

function navInsp(delta: number) {
  const slots = detail.value?.inspSlots ?? []
  if (slots.length === 0) return
  const next = Math.min(Math.max(selectedIndex.value + delta, 0), slots.length - 1)
  selectedKey.value = slots[next].key
}

function dotClass(status: string | null): string {
  switch (status) {
    case 'ok':
      return 'bg-ok'
    case 'err':
    case 'error':
      return 'bg-err'
    case 'run':
    case 'running':
      return 'bg-accent animate-[dotp_1.4s_infinite]'
    case 'stopped':
      return 'bg-warn'
    default:
      return 'bg-idle'
  }
}

function chipOf(status: string | null): { label: string; cls: string } {
  switch (status) {
    case 'ok':
      return { label: 'ok', cls: 'bg-okbg text-ok' }
    case 'error':
    case 'err':
      return { label: 'error', cls: 'bg-errbg text-err' }
    case 'running':
    case 'run':
      return { label: 'running', cls: 'bg-warnbg text-warn' }
    default:
      return { label: 'skipped', cls: 'bg-tag text-ink4' }
  }
}

function tokenClass(kind: JsonTokenKind): string {
  switch (kind) {
    case 'key':
      return 'text-code-key'
    case 'str':
      return 'text-code-str'
    case 'num':
      return 'text-accent'
    case 'lit':
      return 'text-code-lit'
    default:
      return 'text-ink3'
  }
}

onMounted(loadRuns)
</script>
