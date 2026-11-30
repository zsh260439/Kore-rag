<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
    <div
      v-if="evalContext"
      data-trace-eval-context
      class="flex flex-wrap items-center gap-[9px] border-b border-line bg-soft px-6 py-[9px] text-[12px] text-ink3"
    >
      <AppIcon name="i-chart" class="size-[13px] flex-none text-accent" />
      <span>来自评测 Case <b class="font-mono text-[12px] font-medium text-ink">{{ evalContext.id }}</b></span>
      <span class="min-w-0 truncate text-ink3">{{ evalContext.question }}</span>
      <span class="font-mono text-[12px] tabular-nums text-ink3">{{ evalVerdict }}</span>
      <button
        type="button"
        class="ml-auto h-[26px] flex-none rounded-[999px] border border-line2 bg-panel px-3 text-[11.5px] text-ink2 hover:bg-sunk"
        @click="emit('backToCase')"
      >
        返回 Case 审查
      </button>
    </div>
    <div class="tw grid min-h-0 min-w-0 flex-1 grid-cols-[252px_minmax(0,1fr)]">
    <aside class="runs flex min-h-0 flex-col border-r border-line bg-side" aria-label="运行列表">
      <div class="rh flex h-[42px] items-center gap-2 border-b border-line px-3">
        <label class="ssearch flex h-7 flex-1 items-center gap-1.5 rounded-r2 border border-line bg-panel px-2 focus-within:border-line2">
          <AppIcon name="i-search" class="size-3.5 shrink-0 text-ink4" />
          <input
            v-model="query"
            type="text"
            class="h-full min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink4"
            placeholder="搜索问题 / ID / status:ok"
            aria-label="搜索运行：问题、ID、模型或字段限定（status / mode / model / id / conv）"
            @keydown.enter.prevent="openFirstMatch"
            @keydown.esc="query = ''"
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

      <div v-if="searchHint" class="search-hint flex items-center gap-2 border-b border-line px-2.5 py-1.5 text-[10.5px] text-ink4">
        <span class="min-w-0 truncate">{{ searchHint }}</span>
        <span class="ml-auto flex-none tabular-nums">{{ visibleRows.length }} / {{ rows.length }}</span>
      </div>
      <div v-if="droppedRuns > 0" class="flex items-center gap-1.5 border-b border-line px-2.5 py-1.5 text-[10.5px] text-warn">
        <AppIcon name="i-alert" class="size-3 flex-none" />
        <span>{{ droppedRuns }} 条运行字段不合法，已隐藏</span>
      </div>

      <div
        v-bind="containerProps"
        class="runlist min-h-0 flex-1 overflow-auto overscroll-contain p-1.5"
        role="list"
        aria-label="运行列表"
        @keydown="onRunListKeydown"
      >
        <div v-if="listLoading" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">加载中…</div>
        <div v-else-if="visibleRows.length === 0" class="runlist-empty px-2 py-[26px] text-center text-[11.5px] text-ink4">
          没有匹配的运行
        </div>
        <div v-else v-bind="wrapperProps">
          <button
            v-for="entry in virtualRows"
            :key="entry.data.runId"
            type="button"
            class="run relative block w-full overflow-hidden rounded-r2 px-2.5 py-[9px] text-left transition-colors hover:bg-sunk"
            :class="detailId === entry.data.runId ? 'bg-panel shadow-[inset_0_0_0_1px_var(--color-line)]' : ''"
            :style="{ height: `${RUN_ROW_HEIGHT}px` }"
            :data-run-id="entry.data.runId"
            role="listitem"
            :aria-current="detailId === entry.data.runId ? 'true' : undefined"
            :title="entry.data.title"
            @click="openRow(entry.data)"
            @keydown.enter.prevent="openRow(entry.data)"
            @keydown.space.prevent="openRow(entry.data)"
          >
            <div class="l1 flex items-center gap-1.5 text-[12.5px] font-semibold leading-[18px] text-ink">
              <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(entry.data.status)" />
              <span class="ttl min-w-0 flex-1 truncate">{{ entry.data.title }}</span>
              <span class="ml-auto flex-none font-mono text-[10px] font-normal tabular-nums text-ink4">{{ entry.data.timeLabel }}</span>
            </div>
            <div class="l2 mt-[3px] flex items-center gap-1.5 overflow-hidden whitespace-nowrap pl-3 font-mono text-[10.5px] leading-[14px] text-ink4">
              <span class="id min-w-0 truncate">{{ entry.data.runId }}</span>
              <span v-if="entry.data.status === 'err'" class="flex-none text-err">失败</span>
            </div>
            <div class="l3 mt-[3px] flex items-center gap-1.5 overflow-hidden whitespace-nowrap pl-3 font-mono text-[10px] leading-[14px] text-ink4">
              <span class="flex-none">{{ entry.data.modeLabel }}{{ entry.data.think ? ' · 深度思考' : '' }}</span>
              <span class="min-w-0 truncate">{{ entry.data.model }}</span>
              <span v-if="entry.data.status === 'run'" class="live-pill ml-auto flex flex-none items-center gap-1 text-accent">
                <i class="size-[4px] rounded-full bg-accent animate-[dotp_1.4s_infinite]" />
                检索中
              </span>
            </div>
          </button>
        </div>
      </div>
    </aside>

    <section class="rd grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_340px] overflow-hidden bg-bg">
      <div class="rd-pick items-center gap-2 border-b border-line px-[22px] py-2.5">
        <select
          class="h-[34px] min-w-0 flex-1 rounded-r7 border border-line2 bg-panel px-2.5 text-[12.5px] text-ink"
          :value="detailId ?? ''"
          aria-label="选择要查看的运行"
          @change="open('detail', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="row in visibleRows" :key="row.runId" :value="row.runId">
            {{ row.title }} · {{ row.runId }}
          </option>
        </select>
      </div>
      <div ref="mainRef" class="rd-main min-h-0 min-w-0 flex-1 overflow-auto px-[22px] pb-11" @scroll="onMainScroll">
        <div
          v-if="evalRunMissing"
          data-trace-eval-missing
          class="mt-4 flex items-start gap-2 rounded-r2 border border-line bg-soft px-3 py-[9px] text-[12px] text-ink3"
        >
          <AppIcon name="i-alert" class="size-3.5 flex-none text-warn" />
          <span>没有找到该评测 Case 对应的运行（无同问 run），左侧列表仍可查看其它运行。</span>
        </div>

        <Empty v-if="detailId === null && rows.length === 0">
          <EmptyHeader>
            <EmptyTitle>暂无运行记录</EmptyTitle>
            <EmptyDescription>服务端当前没有返回任何运行，无法定位评测 Case 的链路</EmptyDescription>
          </EmptyHeader>
        </Empty>

        <Empty v-else-if="detailId === null">
          <EmptyHeader>
            <EmptyTitle>从左侧选择一条运行</EmptyTitle>
            <EmptyDescription>选中后查看链路时间线、检索命中与回答明细</EmptyDescription>
          </EmptyHeader>
        </Empty>

        <div v-else-if="detailLoading" class="py-14 text-center text-sm text-ink4">加载中…</div>

        <div v-else-if="detailError" class="flex flex-col items-center gap-3 py-14 text-sm text-err">
          <span>{{ detailError }}</span>
          <Button variant="outline" size="sm" @click="detailId && loadDetail(detailId)">重试</Button>
        </div>

        <template v-else-if="detail">
          <Empty v-if="!detail.hasData && detail.status === 'run'">
            <EmptyHeader>
              <EmptyTitle>链路执行中</EmptyTitle>
              <EmptyDescription>{{ pollPaused ? '自动刷新已暂停，可手动刷新查看最新状态' : 'run 尚未写入终态负载，完成后自动刷新' }}</EmptyDescription>
              <Button v-if="pollPaused" variant="outline" size="sm" class="mt-3" @click="detailId && loadDetail(detailId)">刷新</Button>
            </EmptyHeader>
          </Empty>

          <Empty v-else-if="!detail.hasData">
            <EmptyHeader>
              <EmptyTitle>暂无链路详情</EmptyTitle>
              <EmptyDescription>该运行未登记可查看的状态或负载数据</EmptyDescription>
            </EmptyHeader>
          </Empty>

          <div v-else :key="detail.runId" class="trace-enter">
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
                    <span data-trace-model>{{ detail.model }}</span>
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
                  <Button variant="outline" size="sm" @click="copyRunJson">
                    <AppIcon name="i-copy" class="size-3" />
                    JSON
                  </Button>
                  <Button variant="outline" size="sm" :disabled="rerunning || detail.status === 'run'" @click="rerun">
                    <AppIcon name="i-retry" class="size-3" :class="rerunning ? 'animate-spin' : ''" />
                    重跑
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
              <div v-for="(metric, index) in detail.metrics" :key="metric.key" class="mx-i relative min-w-0 border-r border-line px-3 pb-[14px] pt-[10px] last:border-r-0">
                <div class="k whitespace-nowrap text-[10.5px] text-ink4">{{ metric.label }}</div>
                <div class="v mt-[3px] whitespace-nowrap text-[16px] font-medium leading-[1.2] tracking-[-0.02em] tabular-nums text-ink">{{ metricText(metric) }}</div>
                <div class="s mt-[1px] truncate whitespace-nowrap text-[10.5px] tabular-nums text-ink4">{{ metric.sub }}</div>
                <span v-if="metric.ratio !== null" class="mb absolute bottom-[6px] left-3 right-3 h-[2px] overflow-hidden rounded-[1px] bg-sunk">
                  <u
                    class="metric-grow block h-full origin-left bg-accent opacity-45"
                    :style="{ width: `${metric.ratio * 100}%`, animationDelay: `${index * 40}ms` }"
                  />
                </span>
              </div>
            </div>

            <div class="sharebar mb-[2px] mt-2 flex h-[6px] gap-[2px]">
              <i
                v-for="(seg, index) in detail.share"
                :key="index"
                class="share-seg h-[6px] flex-none rounded-[2px]"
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
              <div class="tl-h grid grid-cols-[196px_minmax(0,1fr)_58px] items-end gap-[10px] border-b border-line px-2 pb-[5px] text-[9.5px] font-medium uppercase tracking-[0.08em] text-ink4">
                <span>阶段</span>
                <span class="tl-scale relative block h-[13px] font-mono tracking-normal normal-case">
                  <i
                    v-for="(tick, index) in timelineTicks"
                    :key="tick.text"
                    class="absolute top-[2px] whitespace-nowrap not-italic"
                    :style="{ left: `${tick.left}%`, transform: tickTransform(index, timelineTicks.length) }"
                  >{{ tick.text }}</i>
                </span>
                <span class="r text-right">耗时</span>
              </div>
              <div class="tl border-t border-line" @keydown="onTimelineKeydown">
                <template v-for="(span, index) in detail.stages" :key="span.key">
                  <div
                    v-if="span.level === 0"
                    :data-span-key="span.key"
                    class="tl-row tl-enter grid h-[34px] cursor-pointer grid-cols-[196px_minmax(0,1fr)_58px] items-center gap-[10px] rounded-r1 border-b border-line px-2 transition-colors hover:bg-sunk"
                    :class="selectedKey === span.key ? 'bg-soft' : ''"
                    role="button"
                    tabindex="0"
                    :style="{ animationDelay: `${Math.min(index * 28, 220)}ms` }"
                    @click="selectSpan(span.key)"
                    @mouseenter="showSpanTip(span, $event)"
                    @mouseleave="spanTip = null"
                    @focus="showSpanTip(span, $event)"
                    @blur="spanTip = null"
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
                        class="tl-bar tl-grow absolute top-[6px] h-[7px] rounded-[2px] bg-accent opacity-85"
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
                    :data-span-key="span.key"
                    class="tl-sub tl-enter relative grid h-[30px] cursor-pointer grid-cols-[196px_minmax(0,1fr)_58px] items-center gap-[10px] border-b border-line bg-subhead px-2"
                    :class="selectedKey === span.key ? 'bg-soft' : ''"
                    role="button"
                    tabindex="0"
                    :style="{ animationDelay: `${Math.min(index * 28, 220)}ms` }"
                    @click="selectSpan(span.key)"
                    @mouseenter="showSpanTip(span, $event)"
                    @mouseleave="spanTip = null"
                    @focus="showSpanTip(span, $event)"
                    @blur="spanTip = null"
                  >
                    <div class="tl-name flex min-w-0 items-center gap-1.5 pl-[22px] text-[12px] text-ink3">
                      <i class="sdot size-[5px] flex-none rounded-full" :class="dotClass(span.status)" />
                      <span class="nm truncate">{{ span.name }}</span>
                      <span v-if="span.service" class="svc flex-none rounded-[3px] bg-tag2 px-1 py-[2px] font-mono text-[10px] text-ink4">{{ span.service }}</span>
                    </div>
                    <div class="tl-track relative h-[18px] min-w-0">
                      <span class="absolute inset-x-0 top-1/2 h-px bg-line" />
                      <i
                        class="tl-bar tl-grow absolute top-[7px] h-[4px] rounded-[2px] bg-ink3 opacity-55"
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
                <div v-for="(cell, index) in detail.funnel" :key="cell.key" class="fn fn-enter relative min-w-0 border-l border-line px-4 pb-[14px] pt-[13px] first:border-l-0" :style="{ animationDelay: `${index * 40}ms` }">
                  <div class="k whitespace-nowrap text-[10.5px] tracking-[0.02em] text-ink4">{{ cell.label }}</div>
                  <div class="v mt-[3px] font-mono text-[21px] font-semibold leading-[1.2] tracking-[-0.02em] tabular-nums text-ink">
                    {{ cell.value }}<span class="u ml-[4px] font-mono text-[10px] font-normal text-ink4">{{ cell.unit }}</span>
                  </div>
                  <i
                    v-if="cell.ratio !== null"
                    class="funnel-grow absolute bottom-0 left-0 h-[2px] bg-accent"
                    :style="{ width: `${cell.ratio * 100}%`, animationDelay: `${index * 40}ms` }"
                  />
                </div>
              </div>
              <div
                v-if="detail.retrievalRows.length"
                data-trace-retrieval
                class="mb-5 grid grid-cols-2 gap-x-6 gap-y-[2px] rounded-r4 border border-line bg-panel px-4 py-3 sm:grid-cols-3 lg:grid-cols-4"
              >
                <div
                  v-for="row in detail.retrievalRows"
                  :key="row.k"
                  class="iv flex items-baseline justify-between gap-2 border-b border-line/60 py-[3px] text-[12px] leading-[1.6] last:border-b-0"
                >
                  <span class="k text-[11px] text-ink4">{{ row.k }}</span>
                  <span class="v tabular-nums text-ink2">{{ row.v }}</span>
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
                  v-for="(hit, index) in detail.hits"
                  :key="hit.n"
                  class="hit-row hit-enter grid h-[46px] cursor-pointer grid-cols-[26px_minmax(0,1fr)_72px_72px_72px_72px] items-center gap-2 overflow-hidden border-b border-line px-3 transition-colors hover:bg-sunk last:border-b-0"
                  :class="hit.kept ? '' : 'hit-off'"
                  :style="{ animationDelay: `${Math.min(index * 22, 180)}ms` }"
                  role="button"
                  tabindex="0"
                  @click="openHit(hit)"
                  @keydown.enter.prevent="openHit(hit)"
                  @keydown.space.prevent="openHit(hit)"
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
                      <span class="score-grow absolute inset-y-0 left-0 bg-ink3 opacity-62" :style="{ width: `${score.pct ?? 0}%` }" />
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
              <div v-if="!detail.answerEmpty" class="ans ans-enter border border-line rounded-r2 bg-panel p-[12px_14px]">
                <p class="text-[13px] leading-[1.7] text-ink2">{{ detail.answer }}</p>
                <div class="ans-f mt-[9px] flex flex-wrap items-center gap-[5px] overflow-hidden rounded-r7 border border-line bg-subhead text-[11px] text-ink4">
                  <span class="flex items-center gap-[6px] px-[11px] py-[6px]">引用</span>
                  <template v-if="detail.citedCount === null">
                    <span class="px-[3px] font-mono text-[10px] text-ink4">—</span>
                  </template>
                  <template v-else>
                    <button v-for="n in detail.citedCount" :key="n" type="button" class="ref h-[18px] min-w-[18px] rounded-[3px] bg-chip px-[3px] font-mono text-[10px] text-ink3">{{ n }}</button>
                  </template>
                  <span class="ans-s flex items-center gap-[6px] border-l border-line px-[11px] py-[6px] tabular-nums">
                    {{ detail.keptEvidence }} 条证据<template v-if="detail.stopLabel"> · {{ detail.stopLabel }}</template>
                  </span>
                </div>
              </div>
              <div v-else class="ans empty2 rounded-r2 border border-dashed p-[16px_14px] text-[12.5px] text-ink4">
                {{ detail.status === 'err' ? '本次运行在检索阶段中断，没有生成答案。' : '检索完成后生成答案。' }}
              </div>
            </div>
          </div>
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
            <i
              v-for="(seg, index) in costSegments"
              :key="index"
              class="h-full flex-none rounded-[2px]"
              :class="seg.bad ? 'bg-err' : 'bg-accent'"
              :style="{ flex: seg.ms, opacity: seg.bad ? 0.5 : SHARE_OPACITY[index % SHARE_OPACITY.length] }"
            />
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

        <div v-else-if="detail?.error" class="i-sec border-b border-line px-[14px] py-3">
          <h4 class="mb-[7px] flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.06em] text-ink4">
            运行级错误<span class="io-n font-normal normal-case text-ink4">未落到具体 span</span>
          </h4>
          <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">code</span>
            <span class="v mono break-words font-mono text-[10.5px] text-ink2">{{ detail.error.code }}</span>
          </div>
          <div class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">message</span>
            <span class="v break-words text-ink">{{ detail.error.message }}</span>
          </div>
          <div v-if="detail.error.stage" class="iv grid grid-cols-[70px_minmax(0,1fr)] items-baseline gap-2 py-[2.5px] text-[12.5px] leading-[1.6]">
            <span class="k text-[11px] text-ink4">stage</span>
            <span class="v break-words text-ink">{{ detail.error.stage }}</span>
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

    <TraceEvidenceSheet
      :hit="selectedHit"
      :can-open-document="canOpenDocument"
      @close="selectedHit = null"
      @copy="copyHit"
      @open-document="openDocument"
    />

    <Teleport to="body">
      <div
        v-if="spanTip"
        class="tl-tip fixed z-[80] w-max max-w-[280px] rounded-r7 bg-tip px-[9px] py-[7px] text-[11px] leading-[1.55] text-white shadow-tip"
        :style="{
          left: `${spanTip.x}px`,
          top: `${spanTip.y}px`,
          transform: spanTip.below ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
        }"
        role="tooltip"
      >
        <div class="mb-[3px] flex items-center gap-1.5 text-[11.5px] font-medium">
          <i class="size-[5px] flex-none rounded-full" :class="spanTip.bad ? 'bg-err' : spanTip.ms ? 'bg-[#7aa3f5]' : 'bg-ink4'" />
          {{ spanTip.name }}
        </div>
        <div class="flex justify-between gap-3.5 text-tipmuted"><span>span</span><code class="font-mono text-[10px] text-tiplink">{{ spanTip.spanId }}</code></div>
        <div class="flex justify-between gap-3.5 text-tipmuted"><span>开始</span><b class="font-normal text-white tabular-nums">{{ spanTip.start === null ? PLACEHOLDER : `+${spanTip.start}ms` }}</b></div>
        <div class="flex justify-between gap-3.5 text-tipmuted"><span>持续</span><b class="font-normal text-white tabular-nums">{{ spanTip.ms === null ? '未执行' : `${spanTip.ms}ms` }}</b></div>
        <div class="flex justify-between gap-3.5 text-tipmuted"><span>占本轮</span><b class="font-normal text-white tabular-nums">{{ spanTip.pct === null ? PLACEHOLDER : `${spanTip.pct}%` }}</b></div>
        <div class="flex justify-between gap-3.5 text-tipmuted"><span>服务</span><b class="font-normal text-white">{{ spanTip.service }}</b></div>
      </div>
    </Teleport>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useVirtualList } from '@vueuse/core'
import AppIcon from '@/components/ui/AppIcon.vue'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { fetchRunDetail, fetchRuns, rerunRun } from '@/api/runs'
import type { EvalCaseDetail } from '@kore/share-type'
import { useToast } from '@/composables/use-toast'
import { useModuleNav } from '@/modules/module-nav'
import TraceEvidenceSheet from './TraceEvidenceSheet.vue'
import {
  PLACEHOLDER,
  TRACE_FILTERS,
  countByStatus,
  defaultTraceRunId,
  filterRows,
  jsonTokens,
  metricMotionOf,
  parseTraceQuery,
  sortRowsNewestFirst,
  statusStyleOf,
  summarizeRow,
  summarizeTraceDetail,
  type JsonTokenKind,
  type HitRowModel,
  type MetricModel,
  type TraceDetailModel,
  type TraceFilterKey,
  type TraceRow,
  type TimelineSpanModel,
} from './trace-view'

type TraceSection = 'list' | 'detail'

const props = defineProps<{ evalContext?: EvalCaseDetail | null; canOpenDocument?: boolean }>()
const emit = defineEmits<{ backToCase: []; openDocument: [hit: HitRowModel] }>()

const { detailId, open, go } = useModuleNav<TraceSection>('list')
const { push } = useToast()

/** 带评测上下文但列表里没有该 Case 的 run：只在详情区提示，不锁死列表，也不退回无关 run 冒充。 */
const evalRunMissing = computed(
  () => props.evalContext != null && detailId.value === null && rows.value.length > 0,
)

/** 来源条判定：未知判定显示「—」，不把 null 当 pass。 */
const evalVerdict = computed(() => {
  const context = props.evalContext
  if (context === undefined || context === null) return ''
  const verdict = context.passed === null ? PLACEHOLDER : context.passed ? 'pass' : 'fail'
  const score = context.score === null ? PLACEHOLDER : context.score.toFixed(1)
  return `${verdict} · ${score}`
})

const rows = ref<TraceRow[]>([])
/** 服务端返回但不合契约、已隐藏的行数；不静默少数据。 */
const droppedRuns = ref(0)
const listLoading = ref(true)
const rerunning = ref(false)
const query = ref('')
const filter = ref<TraceFilterKey>('all')

const counts = computed(() => countByStatus(rows.value))
const visibleRows = computed(() => filterRows(rows.value, filter.value, query.value))

const RUN_ROW_HEIGHT = 73
const { list: virtualRows, containerProps, wrapperProps, scrollTo } = useVirtualList(visibleRows, {
  itemHeight: RUN_ROW_HEIGHT,
  overscan: 8,
})

const searchHint = computed(() => {
  const parsed = parseTraceQuery(query.value)
  if (parsed.unknown.length > 0) {
    return `未识别的限定：${parsed.unknown.join(' ')}，已按自由词匹配`
  }
  if (parsed.filters.length === 0) return ''
  return `限定 ${parsed.filters.map((item) => `${item.key}:${item.value}`).join(' · ')} ·`
})

const detail = ref<TraceDetailModel | null>(null)
const selectedHit = ref<HitRowModel | null>(null)
const detailLoading = ref(false)
const detailError = ref<string | null>(null)
const pollPaused = ref(false)
const selectedKey = ref<string | null>(null)
const scrolled = ref(false)
const mainRef = ref<HTMLElement | null>(null)
const headRef = ref<HTMLElement | null>(null)

/** 指标滚动：每次打开一条已完成 run 时从 0 滚到真实值；运行中不启动。 */
const animatedMetrics = ref<Record<string, number>>({})
const motionSignature = ref('')
let motionRaf = 0
let metricStart = 0
let detailPoll = 0
let detailPollCount = 0
const DETAIL_POLL_LIMIT = 40
const METRIC_DURATION = 480

const SHARE_OPACITY = [0.92, 0.74, 0.58, 0.44, 0.32]

const selectedSlot = computed(() => {
  const model = detail.value
  if (model === null) return null
  return model.inspSlots.find((slot) => slot.key === selectedKey.value) ?? model.inspSlots[0] ?? null
})

const selectedIndex = computed(() => {
  const model = detail.value
  if (model === null) return 0
  const index = model.inspSlots.findIndex((slot) => slot.key === selectedKey.value)
  return index < 0 ? 0 : index
})

/** 顶层阶段总耗时：时间线刻度、占比条、检查器共用同一份求和。 */
const stageTotalMs = computed(() => {
  const model = detail.value
  if (model === null) return 0
  return model.stages
    .filter((span) => span.level === 0)
    .reduce((sum, span) => sum + (span.ms ?? 0), 0)
})

const costSegments = computed(() => {
  const top = (detail.value?.stages ?? []).filter((span) => span.level === 0)
  const total = stageTotalMs.value
  return top
    .filter((span) => (span.ms ?? 0) > 0)
    .map((span) => ({
      label: span.name,
      ms: span.ms ?? 0,
      pct: total > 0 ? Math.round(((span.ms ?? 0) / total) * 100) : 0,
      bad: span.status === 'error',
    }))
})

const payloadTokens = computed(() => (selectedSlot.value ? jsonTokens(selectedSlot.value.insp.payloadText) : []))

const timelineTicks = computed(() => {
  const total = stageTotalMs.value
  if (total <= 0) return []
  return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    left: ratio * 100,
    text: ratio === 1 ? `${(total / 1000).toFixed(2)}s` : `${Math.round(total * ratio)}ms`,
  }))
})

const spanTip = ref<{ name: string; spanId: string; start: number | null; ms: number | null; pct: number | null; service: string; bad: boolean; x: number; y: number; below: boolean } | null>(null)

function showSpanTip(span: TimelineSpanModel, event: MouseEvent | FocusEvent) {
  const target = event.currentTarget as HTMLElement
  const track = target.querySelector('.tl-track') ?? target
  const box = track.getBoundingClientRect()
  const total = stageTotalMs.value
  spanTip.value = {
    name: span.name,
    spanId: span.spanId ?? PLACEHOLDER,
    start: span.start,
    ms: span.ms,
    pct: total > 0 && span.ms !== null ? Number(((span.ms / total) * 100).toFixed(1)) : null,
    service: span.service ?? '',
    bad: span.status === 'error',
    x: Math.min(Math.max(box.left + box.width / 2, 150), window.innerWidth - 150),
    y: box.top < 170 ? box.bottom + 7 : box.top - 7,
    below: box.top < 170,
  }
}

function tickTransform(index: number, count: number): string {
  if (index === 0) return 'none'
  if (index === count - 1) return 'translateX(-100%)'
  return 'translateX(-50%)'
}

async function loadRuns() {
  const result = await fetchRuns()
  listLoading.value = false
  rows.value = result.ok ? sortRowsNewestFirst(result.runs.map(summarizeRow)) : []
  droppedRuns.value = result.dropped
  const target = defaultTraceRunId(rows.value, props.evalContext?.question, props.evalContext?.runId)
  if (detailId.value === null && target !== null) open('detail', target)
}

async function loadDetail(id: string, silent = false) {
  if (!silent) {
    detailLoading.value = true
    detail.value = null
    detailError.value = null
    pollPaused.value = false
    detailPollCount = 0
  }
  const result = await fetchRunDetail(id)
  if (id !== detailId.value) return
  detailLoading.value = false
  if (!result.ok) {
    // 静默续拉失败时保留上一份详情，避免一次瞬断把链路清成空态。
    if (!silent) detailError.value = '链路详情加载失败，请稍后重试'
    // 只有已知仍在执行的 run 值得重试；终态 run 拉取失败直接停在错误态。
    if (detail.value?.status === 'run') schedulePoll(id)
    return
  }
  detail.value = summarizeTraceDetail(id, result)
  const slots = detail.value.inspSlots
  const failed = slots.find((slot) => slot.insp.error !== null)
  selectedKey.value =
    detail.value.status === 'err'
      ? (failed ?? slots[slots.length - 1])?.key ?? null
      : slots[0]?.key ?? null
  await nextTick()
  mainRef.value?.scrollTo({ top: 0 })
  scrolled.value = false
  await measureHead()
  startMetricMotion()
  if (detail.value.status === 'run') {
    schedulePoll(id)
  } else if (silent) {
    void loadRuns()
  }
}

/** 执行中续拉：终态或卸载即停；切到别的 run 时旧定时器已由 watch 清掉。 */
function schedulePoll(id: string) {
  window.clearTimeout(detailPoll)
  if (detailPollCount >= DETAIL_POLL_LIMIT) {
    // 到上限必须显式告诉用户已停止自动刷新，不能继续显示“完成后自动刷新”。
    pollPaused.value = true
    return
  }
  pollPaused.value = false
  detailPollCount += 1
  detailPoll = window.setTimeout(() => {
    void loadDetail(id, true)
  }, 1500)
}

function metricText(metric: MetricModel): string {
  const current = animatedMetrics.value[metric.key]
  if (current === undefined) return metric.value
  if (metric.format === 's2') return `${(current / 1000).toFixed(2)}s`
  if (metric.format === 'ms') return `${Math.round(current)}ms`
  if (metric.format === 'cite') return `${Math.round(current)} 处`
  if (metric.format === 'pair') return `${Math.round(current)} → ${metric.suffix}`
  return Math.round(current).toLocaleString('zh-CN')
}

function startMetricMotion() {
  cancelAnimationFrame(motionRaf)
  animatedMetrics.value = {}
  const model = detail.value
  if (model === null) return
  const motions = model.metrics.map((metric) => ({ key: metric.key, motion: metricMotionOf(metric, model.status) }))
  const signature = `${model.runId}|${model.status}`
  if (motions.every((item) => item.motion === null) || signature === motionSignature.value) return
  motionSignature.value = signature
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  metricStart = performance.now()
  const frame = (now: number) => {
    const progress = Math.min(1, (now - metricStart) / METRIC_DURATION)
    const eased = 1 - (1 - progress) ** 3
    const next: Record<string, number> = {}
    for (const item of motions) {
      if (item.motion !== null) next[item.key] = item.motion.target * eased
    }
    animatedMetrics.value = next
    if (progress < 1) motionRaf = requestAnimationFrame(frame)
    else animatedMetrics.value = {}
  }
  motionRaf = requestAnimationFrame(frame)
}

watch(
  detailId,
  (id) => {
    window.clearTimeout(detailPoll)
    if (id === null) {
      detail.value = null
      detailError.value = null
      selectedKey.value = null
      return
    }
    void loadDetail(id)
  },
  { immediate: true },
)

/** 评测上下文切换（进入 / 返回 / 换 Case）时按 runId 或问题重新定位；列表未就绪时由 loadRuns 兜底。 */
watch(
  () => [props.evalContext?.runId, props.evalContext?.question] as const,
  ([, question]) => {
    if (rows.value.length === 0) return
    const target = defaultTraceRunId(rows.value, question, props.evalContext?.runId)
    if (target === null) {
      if (props.evalContext) go('list')
      return
    }
    open('detail', target)
  },
)

async function measureHead() {
  await nextTick()
  if (mainRef.value && headRef.value) {
    mainRef.value.style.setProperty('--trhead-h', `${headRef.value.offsetHeight}px`)
  }
}

function onMainScroll() {
  scrolled.value = (mainRef.value?.scrollTop ?? 0) > 0
  spanTip.value = null
}

function openRow(row: TraceRow) {
  open('detail', row.runId)
}

/** 搜索回车：直接打开当前筛选结果的第一条，减少「搜到后还要再点一下」。 */
function openFirstMatch() {
  const first = visibleRows.value[0]
  if (first) open('detail', first.runId)
}

/** 列表键盘：↑↓ 在真实 run 间移动并聚焦，对齐基准 runList.onkeydown。 */
function onRunListKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-run-id]')
  if (!target) return
  event.preventDefault()
  const index = visibleRows.value.findIndex((row) => row.runId === target.dataset.runId)
  const next = visibleRows.value[index + (event.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  open('detail', next.runId)
  void nextTick(() => {
    const el = document.querySelector<HTMLElement>(`[data-run-id="${next.runId}"]`)
    el?.scrollIntoView({ block: 'nearest' })
    el?.focus()
  })
}

function selectSpan(key: string) {
  selectedKey.value = key
}

function openHit(row: HitRowModel) {
  selectedHit.value = row
}

function openDocument(row: HitRowModel) {
  selectedHit.value = null
  emit('openDocument', row)
}

async function copyHit(row: HitRowModel) {
  try {
    await navigator.clipboard.writeText(row.text)
    push('片段已复制')
  } catch {
    push('复制失败，请手动选择文本')
  }
}

/** 时间线键盘导航：↑↓ 上下移动，←→ 在阶段与首个子步骤之间切换，对齐基准 §2.11-1。 */
function onTimelineKeydown(event: KeyboardEvent) {
  const keys = (detail.value?.stages ?? []).map((span) => span.key)
  const focusedKey = (event.target as HTMLElement).closest<HTMLElement>('[data-span-key]')?.dataset.spanKey
  const index = keys.indexOf(focusedKey ?? selectedKey.value ?? '')
  if (index < 0) return
  const span = detail.value?.stages[index]
  if (!span) return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    selectSpan(span.key)
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const next = keys[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (next !== undefined) focusSpan(next)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    if (span.level === 0 && detail.value?.stages[index + 1]?.level === 1) focusSpan(detail.value.stages[index + 1].key)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    if (span.level === 1) focusSpan(span.key.split('.')[0])
  }
}

/** 选中后把焦点接回新行，否则下一键会落回旧节点。 */
function focusSpan(key: string) {
  selectSpan(key)
  void nextTick(() => {
    document.querySelector<HTMLElement>(`.tl [data-span-key="${key}"]`)?.focus({ preventScroll: true })
  })
}

async function copyRunId() {
  if (!detail.value) return
  await navigator.clipboard.writeText(detail.value.runId)
  push('已复制运行 ID')
}

async function copyRunJson() {
  if (!detail.value) return
  await navigator.clipboard.writeText(detail.value.payloadText)
  push('已复制 Run JSON')
}

/** 重跑：沿用原会话与问题真实发起新 run，完成后刷新列表并跳到新链路。 */
async function rerun() {
  const row = rows.value.find((item) => item.runId === detail.value?.runId)
  if (row === undefined) return
  rerunning.value = true
  const result = await rerunRun(row)
  rerunning.value = false
  if (!result.ok || result.runId === null) {
    push(result.message ?? '重跑失败')
    return
  }
  push(`已发起重跑 · ${result.runId}`)
  await loadRuns()
  if (detailId.value === result.runId) await loadDetail(result.runId)
  else open('detail', result.runId)
}

function navInsp(delta: number) {
  const slots = detail.value?.inspSlots ?? []
  if (slots.length === 0) return
  const next = Math.min(Math.max(selectedIndex.value + delta, 0), slots.length - 1)
  selectedKey.value = slots[next].key
}

function dotClass(status: string | null): string {
  return statusStyleOf(status).dot
}

function chipOf(status: string | null): { label: string; cls: string } {
  const style = statusStyleOf(status)
  return { label: style.chipLabel, cls: style.chipClass }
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

watch([visibleRows, filter], () => {
  void nextTick(() => scrollTo(0))
})

onMounted(loadRuns)
onBeforeUnmount(() => {
  cancelAnimationFrame(motionRaf)
  window.clearTimeout(detailPoll)
})
</script>

<style scoped>
/* 1180 以下对齐基准：隐藏 236px 列表，改用顶部选择器，避免详情头被挤到裁切。 */
.rd-pick {
  display: none;
}

@media (max-width: 1180px) {
  .tw {
    grid-template-columns: minmax(0, 1fr);
  }
  .runs {
    display: none;
  }
  .rd {
    grid-template-columns: minmax(0, 1fr) 312px;
    grid-template-rows: auto minmax(0, 1fr);
  }
  .rd-pick {
    display: flex;
    grid-column: 1 / -1;
  }
}

@media (max-width: 900px) {
  .rd {
    display: block;
    overflow: auto;
  }
  .rd-main {
    overflow: visible;
    padding-bottom: 8px;
  }
  .insp {
    max-height: none;
    border-top: 1px solid var(--color-line);
  }
  .tr-h {
    flex-wrap: wrap;
    gap: 10px;
  }
  .tr-acts {
    order: 3;
    margin-left: 0;
    width: 100%;
  }
  .tr-acts > * {
    flex: 1;
    justify-content: center;
  }
}

/* 页面进入：对齐基准 .view.on / .page 的 viewIn（透明度 + 4~7px 上移）。 */
.trace-enter {
  animation: trace-view-in 0.32s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

/* 指标条：基准 countUp 480ms cubic ease-out；数字由 JS 逐帧更新。 */
.mx-i {
  animation: trace-block-in 0.38s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}
.mx-i:nth-child(2) {
  animation-delay: 0.03s;
}
.mx-i:nth-child(3) {
  animation-delay: 0.06s;
}
.mx-i:nth-child(4) {
  animation-delay: 0.09s;
}
.mx-i:nth-child(5) {
  animation-delay: 0.12s;
}

/* 耗时构成条：宽度过渡 + 首帧 scaleX 生长，对应基准 sharebar / barGrow。 */
.share-seg {
  transform-origin: left center;
  animation: trace-bar-grow 0.8s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.metric-grow {
  transform-origin: left center;
  animation: trace-bar-grow 0.8s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.funnel-grow {
  transform-origin: left center;
  animation: trace-bar-grow 0.4s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.tl-scale i {
  font-style: normal;
  font-size: 9.5px;
  color: var(--color-ink5);
}

.tl-enter {
  animation: trace-step-in 0.38s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.tl-grow {
  transform-origin: left center;
  animation: trace-bar-grow 0.56s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.fn-enter {
  animation: trace-block-in 0.42s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.hit-enter {
  /* 不用 both：动画结束后要回落到 .hit-off 的 0.62 透明度。 */
  animation: trace-step-in 0.32s cubic-bezier(0.22, 0.72, 0.3, 1) backwards;
}

/* 未保留片段：对齐基准 .hit-row.off 的 .62 透明度，并加一层灰色底纹。 */
.hit-off {
  opacity: 0.62;
  background: var(--color-tint);
}

.hit-off:hover {
  opacity: 0.9;
}

.score-grow {
  transform-origin: left center;
  animation: trace-bar-grow 0.5s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

.ans-enter {
  animation: trace-block-in 0.44s cubic-bezier(0.22, 0.72, 0.3, 1) both;
}

@keyframes trace-view-in {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes trace-block-in {
  from {
    opacity: 0;
    transform: translateY(7px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes trace-step-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes trace-bar-grow {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .trace-enter,
  .mx-i,
  .share-seg,
  .metric-grow,
  .funnel-grow,
  .tl-enter,
  .tl-grow,
  .fn-enter,
  .hit-enter,
  .score-grow,
  .ans-enter {
    animation: none;
  }
}
</style>
