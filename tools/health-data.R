# 「公共卫生」的资料和测试用的标准答案, 从 R 版的传染病模型生成
#
# R 版是用户自己的另一个项目 (传染病模型, R 语言 + Shiny)。温故里的是照它用 JavaScript 重写的:
#   js/health/data.js         年龄分组、各年龄的住院和去世比例、8 种真实的病、两份接触调查
#   js/health/places-prem.js  三个「推算」的接触矩阵 (Prem 等 2021, GPL-3.0, 所以单独放一个文件)
#   tests/fixtures/health-r.json  R 版算出来的结果, tests/health-model.test.js 拿 JavaScript 版来对
#
# 用法 (要装 R 和 jsonlite、deSolve):
#   Rscript tools/health-data.R <R 版传染病模型的文件夹>
# 在温故的文件夹里跑。

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 1) stop("要写 R 版传染病模型的文件夹")
src <- normalizePath(args[1])
out <- getwd()
if (!file.exists(file.path(out, "sw.js"))) stop("要在温故的文件夹里跑")

library(jsonlite)
# R 版的文件开头会 library(deSolve); 画图的 Rplots.pdf 不要写进温故
pdf(NULL)
source(file.path(src, "age_data.R"), encoding = "UTF-8")
source(file.path(src, "model.R"), encoding = "UTF-8")
source(file.path(src, "diseases.R"), encoding = "UTF-8")
source(file.path(src, "best.R"), encoding = "UTF-8")

# ---------- 资料 ----------
js_num <- function(x, digits = 10) paste(format(signif(x, digits), scientific = FALSE, trim = TRUE, drop0trailing = TRUE), collapse = ", ")
js_str <- function(s) toJSON(s, auto_unbox = TRUE)
place_js <- function(id) {
  pl <- age_places[[id]]
  rows <- apply(pl$contacts, 1, function(r) paste0("      [", js_num(r), "],"))
  c(sprintf("  %s: {", id),
    sprintf("    name: %s,", js_str(pl$zh)),
    sprintf("    kind: %s,", js_str(pl$kind)),
    sprintf("    source: %s,", js_str(pl$source)),
    sprintf("    pop: [%s],", js_num(pl$pop)),
    "    contacts: [", rows, "    ],",
    "  },")
}
today <- format(Sys.Date())
survey <- names(age_places)[sapply(age_places, function(pl) pl$kind == "survey")]
model  <- names(age_places)[sapply(age_places, function(pl) pl$kind == "model")]

d <- known_diseases
data_js <- c(
  "// 公共卫生 (传染病模型) 的资料。tools/health-data.R 从 R 版的传染病模型生成, 别手改。",
  sprintf("// 生成日期: %s", today),
  "//",
  "// 人口: 联合国《世界人口展望 2019》2020 年各年龄组的比例 (CC BY 3.0 IGO)。",
  "// 接触: contacts 第 i 行第 j 列 = i 组的一个人平均每天跟 j 组的几个人接触。",
  "// 三个「推算」的地方在 places-prem.js (GPL-3.0)。",
  "import { PREM } from './places-prem.js';",
  "",
  sprintf("export const AGE_GROUPS = %s;", toJSON(age_groups)),
  "",
  "// 新冠早期 (还没有疫苗时) 各年龄组: hosp 被传染的人里住院的比例 (Verity 等 2020 表 3), death 被传染的人里去世的比例 (表 1)",
  "export const COVID_EARLY = {",
  sprintf("  hosp: [%s],", js_num(covid_early$hosp)),
  sprintf("  death: [%s],", js_num(covid_early$death)),
  "};",
  "",
  "// 8 种真实的病: R0、gen 一代传一代几天、death 每 100 个得病的人去世几个 (出处见 README「公共卫生」)",
  "export const DISEASES = [",
  sprintf("  { id: %s, name: %s, R0: %s, gen: %s, death: %s },",
          sapply(d$id, js_str), sapply(d$name_zh, js_str), d$R0, d$gen_days, d$death_pct),
  "];",
  "",
  "export const PLACES = {",
  unlist(lapply(survey, place_js)),
  "  ...PREM,",
  "};",
  "",
  sprintf("export const PLACE_ORDER = %s;", toJSON(names(age_places))),
  ""
)
prem_js <- c(
  "// 推算的接触矩阵: Prem 等 2021 (github.com/kieshaprem/synthetic-contact-matrices, 提交 7fcb698)。",
  "// 这个文件按 GPL-3.0 发布 (跟原来的资料一样), 别的文件不受影响。",
  "// tools/health-data.R 从 R 版的传染病模型生成, 别手改。人口比例同 data.js。",
  "export const PREM = {",
  unlist(lapply(model, place_js)),
  "};",
  ""
)
dir.create(file.path(out, "js/health"), showWarnings = FALSE, recursive = TRUE)
writeLines(data_js, file.path(out, "js/health/data.js"), useBytes = TRUE)
writeLines(prem_js, file.path(out, "js/health/places-prem.js"), useBytes = TRUE)

# ---------- 标准答案 ----------
# 每种情况: 设置 (跟 JavaScript 版的 runModel 一样的名字) 和 R 算出来的结果
pol_json <- function(pol) {
  pol$lockdown$end <- min(pol$lockdown$end, 1e9)
  pol
}
whole_rows <- function(r) r[abs(r$time - round(r$time)) < 1e-6, ]
case <- function(name, ..., place = "cn_survey", custom_place = NULL, days = 160,
                 policies = no_policies(), long = no_long_term()) {
  args <- list(...)
  pl <- if (is.null(custom_place)) age_places[[place]] else custom_place
  r <- do.call(run_model, c(args, list(place = pl, days = days, policies = policies, long = long)))
  beta  <- if (is.null(args$beta)) 0.3 else args$beta
  gamma <- if (is.null(args$gamma)) 0.1 else args$gamma
  beds  <- if (is.null(args$beds)) 30 else args$beds
  s <- summarize_model(r, beta, gamma, beds)
  w <- whole_rows(r)
  # 测试用的曲线: 一年以内每天一个点, 再长每 10 天一个 (文件小一点)
  if (days > 365) w <- w[w$time %% 10 == 0, ]
  list(
    name = name,
    settings = c(args, list(place = if (is.null(custom_place)) place else "custom", days = days,
                            policies = pol_json(policies), long = long)),
    custom_place = if (is.null(custom_place)) NULL else list(pop = custom_place$pop, contacts = custom_place$contacts),
    summary = s,
    by_age = summarize_by_age(r)[, -1],
    daily = if (days <= 730) daily_counts(r) else NULL,
    series = list(day = w$time, S = w$S, E = w$E, I = w$I, H = w$H, R = w$R, D = w$D, V = w$V),
    periods = policy_periods(policies, r)
  )
}

# 均匀接触 (只看人数多少) + 各组一样的住院、去世比例: 结果要跟第 6 版 (不分年龄) 一模一样
uni <- age_places$cn_survey
uni$contacts <- matrix(rep(10 * uni$pop, each = 9), nrow = 9)

all_pol <- no_policies()
all_pol$mask$on <- TRUE; all_pol$lockdown$on <- TRUE; all_pol$isolation$on <- TRUE; all_pol$vaccine$on <- TRUE
vac <- function(order, start = 30) { p <- no_policies(); p$vaccine$on <- TRUE; p$vaccine$order <- order; p$vaccine$start <- start; p }
beds_pol <- no_policies()
beds_pol$lockdown <- list(on = TRUE, start = 0, end = Inf, effect = 0.5, by_beds = TRUE, on_at = 9, off_at = 7)
iso_pol <- no_policies(); iso_pol$isolation$on <- TRUE
big_vax <- no_policies(); big_vax$vaccine$on <- TRUE
measles <- no_long_term(); measles$on <- TRUE; measles$season <- "school"
flu_long <- no_long_term(); flu_long$on <- TRUE; flu_long$wane <- TRUE; flu_long$wane_years <- 1; flu_long$season <- "winter"
infant <- no_long_term(); infant$on <- TRUE; infant$infant_vax <- 0.9; infant$wane <- TRUE

cases <- list(
  case("默认"),
  case("均匀接触", custom_place = uni, p_hosp = 0.05, p_death = 0.2),
  case("均匀接触 床位够", custom_place = uni, p_hosp = 0.05, p_death = 0.2, p_death_nobed = 0.2),
  case("英国", place = "uk_survey"),
  case("中国推算", place = "cn_model"),
  case("香港推算", place = "hk_model"),
  case("美国推算", place = "us_model"),
  case("没有潜伏期", latent_days = 0),
  case("严重两倍 一万张床外", severity = 2, beds = 100, hosp_days = 14, p_death_nobed = 0.8),
  case("全部政策", policies = all_pol, days = 365),
  case("疫苗老人先", policies = vac("old_first")),
  case("疫苗年轻人先", policies = vac("young_first")),
  case("疫苗不分先后", policies = vac("even")),
  case("疫苗按编号", policies = vac(c(3, 2, 9, 8, 7, 6, 5, 4, 1))),
  case("隔离", policies = iso_pol, days = 200),
  case("看床位开关", policies = beds_pol, days = 730),
  case("一千万人打疫苗", N = 1e7, I0 = 1, policies = big_vax, days = 730),
  case("麻疹好几年", N = 1e6, beta = 3, gamma = 0.2, latent_days = 7, days = 3650, long = measles),
  case("流感每年冬天", N = 1e5, beta = 0.5, gamma = 1 / 3, latent_days = 2, days = 1825, long = flu_long),
  case("新生儿打疫苗", N = 1e5, beta = 0.4, days = 1460, long = infant)
)

# 找最好的办法
settings <- list(N = 10000, I0 = 10, beta = 0.3, gamma = 0.1, latent_days = 5, place = age_places$cn_survey,
                 severity = 1, hosp_days = 10, beds = 30, p_death_nobed = 0.5, days = 160)
bl <- best_lock_start(settings, no_policies(), duration = 30, effect = 0.5, last_start = 120)
bt <- best_lock_trigger(settings, no_policies(), effect = 0.5)
vac_pol <- no_policies(); vac_pol$vaccine$on <- TRUE
bv <- best_vaccine_order(settings, vac_pol)

# 像哪些病
sims <- lapply(list(c(2.2, 7.5, 0.66), c(15, 11.7, 0.2), c(1.3, 2, NA), c(3, 15, 1)), function(x) {
  s <- similar_diseases(x[1], x[2], x[3])
  list(R0 = x[1], gen = x[2], death = if (is.na(x[3])) NULL else x[3], ids = s$id, distance = s$distance)
})

fixture <- list(
  generated = today,
  note = "R 版传染病模型 (deSolve lsoda) 算的结果, tools/health-data.R 生成",
  cases = cases,
  best = list(
    lock_start = list(duration = 30, effect = 0.5, last_start = 120, best = bl$best, none = bl$none[c("peak_sick", "ever_sick", "deaths")]),
    lock_trigger = list(effect = 0.5, best = bt$best, kept = bt$kept, table = bt$table),
    vaccine = bv
  ),
  similar = sims
)
dir.create(file.path(out, "tests/fixtures"), showWarnings = FALSE, recursive = TRUE)
write_json(fixture, file.path(out, "tests/fixtures/health-r.json"), digits = 8, auto_unbox = TRUE, null = "null", na = "null")
cat("写好了: js/health/data.js、js/health/places-prem.js、tests/fixtures/health-r.json\n")
