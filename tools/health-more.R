# 「公共卫生」另外五页 (1978 年学校流感、谣言、蚊子传的病、僵尸、糖尿病) 的资料和标准答案, 从 R 版生成
#   js/health/school-data.js          1978 年学校流感每天卧床、恢复期的人数
#   js/health/ncd-data.js             糖尿病用的人口、去世比例、出生 (联合国《世界人口展望 2024》) 和调查
#   tests/fixtures/health-more-r.json R 版算出来的结果, tests/health-more.test.js 拿 JavaScript 版来对
#
# 用法 (要装 R 和 jsonlite、deSolve), 在温故的文件夹里跑:
#   Rscript tools/health-more.R <R 版传染病模型的文件夹>

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 1) stop("要写 R 版传染病模型的文件夹")
src <- normalizePath(args[1])
out <- getwd()
if (!file.exists(file.path(out, "sw.js"))) stop("要在温故的文件夹里跑")

library(jsonlite)
pdf(NULL)
old <- setwd(src)
for (f in c("age_data.R", "model.R", "calibrate.R", "rumor.R", "vector.R", "zombie.R", "ncd_data.R", "ncd.R")) source(f, encoding = "UTF-8")
school_flu <- load_school_flu()
setwd(old)

js_num <- function(x, digits = 8) paste(format(signif(x, digits), scientific = FALSE, trim = TRUE, drop0trailing = TRUE), collapse = ", ")
today <- format(Sys.Date())
whole <- function(r) r[abs(r$time - round(r$time)) < 1e-6, ]

# ---------- 资料 ----------
school_js <- c(
  "// 1978 年 1 月英国北部一所寄宿学校的流感 (甲型 H1N1): 763 个男生, 512 人病倒。",
  "// 出处: 《英国医学杂志》1978 年 3 月 4 日「Influenza in a boarding school」; 原文只有图,",
  "// 每天的数字是 De Vries 等 2006《A Course in Mathematical Biology》第 9 章从图上读的 (R 的 outbreaks 扩展包, MIT)。",
  "// tools/health-more.R 生成, 别手改。day: 第几天 (1 月 21 日是第 0 天)",
  "export const SCHOOL = {",
  "  N: 763,",
  "  sick: 512,",
  sprintf("  day: [%s],", js_num(school_flu$day)),
  sprintf("  in_bed: [%s],", js_num(school_flu$in_bed)),
  sprintf("  convalescent: [%s],", js_num(school_flu$convalescent)),
  "};",
  ""
)
nc <- ncd_china
mx_cols <- apply(nc$mx, 2, function(col) paste0("    [", js_num(col), "],"))
ncd_js <- c(
  "// 糖尿病 (不传染的病) 用的资料。tools/health-more.R 从 R 版生成, 别手改。",
  "// 人口、去世比例、出生: 联合国《世界人口展望 2024》(中国, 男女合起来, 2025 年以后是中间方案的预测, CC BY 3.0 IGO)",
  "// 糖尿病、糖尿病前期: Li 等 2020, BMJ 2020;369:m997, 表 3 (2015–2017 年调查, 美国糖尿病协会的标准)",
  "export const NCD = {",
  sprintf("  start: %d,", nc$start),
  "  // 起点那年 (7 月 1 日) 0 岁、1 岁……99 岁、100 岁以上各有多少人",
  sprintf("  pop: [%s],", js_num(nc$pop, 10)),
  "  // mx[第几年][几岁]: 每个年龄每年去世的比例 (第 0 个是起点那年)",
  "  mx: [", mx_cols, "  ],",
  "  // 每年出生多少人 (从起点那年起)",
  sprintf("  births: [%s],", js_num(nc$births, 10)),
  "  // 联合国预测的总人口、18 岁以上 (核对用)",
  sprintf("  un_total: [%s],", js_num(nc$un_total, 10)),
  sprintf("  un_adult: [%s],", js_num(nc$un_adult, 10)),
  "  // 调查的年龄组 18–29、30–39……70 以上: 有糖尿病、糖尿病前期的比例",
  sprintf("  survey_ages: [%s],", js_num(nc$survey_ages)),
  sprintf("  diabetes: [%s],", js_num(nc$diabetes)),
  sprintf("  prediabetes: [%s],", js_num(nc$prediabetes)),
  "};",
  ""
)
writeLines(school_js, file.path(out, "js/health/school-data.js"), useBytes = TRUE)
writeLines(ncd_js, file.path(out, "js/health/ncd-data.js"), useBytes = TRUE)

# ---------- 标准答案 ----------
# 学校流感
d <- school_flu
fit1 <- calibrate(d)
r1 <- run_school(fit1$beta, fit1$sick_days, 14)
fit2 <- calibrate_detail(d)
r2 <- run_school_detail(fit2$beta, fit2$infectious_days, fit2$bed_days, fit2$conv_days, 14)
r2d <- run_school_detail(1, 2, 2, 2, 14)
school <- list(
  simple = list(fit = fit1, error_at_1_3 = fit_error(1, 3, d), in_bed = model_in_bed(r1, d$day),
                ever = school_N - tail(r1$S, 1)),
  detail = list(fit = fit2, error_at_default = fit_error_detail(1, 2, 2, 2, d),
                bed = pick_days(r2, "B", d$day), conv = pick_days(r2, "C", d$day), ever = tail(r2$ever, 1),
                default_bed = pick_days(r2d, "B", d$day), default_conv = pick_days(r2d, "C", d$day),
                gates3_error = fit_error_detail(fit2$beta, fit2$infectious_days, fit2$bed_days, fit2$conv_days, d) )
)

# 谣言
rumor_case <- function(name, ...) {
  s <- rumor_defaults(); ch <- list(...)
  for (k in names(ch)) s[[k]] <- ch[[k]]
  r <- run_rumor(s); w <- whole(r)
  list(name = name, settings = s, summary = summarize_rumor(r, s),
       series = list(day = w$time, X = w$X, Y = w$Y, Z = w$Z, K = w$K, believed = w$believed))
}
deb <- function(start, reach) list(on = TRUE, start = start, reach = reach)
rumor <- list(
  classic = classic_never(),
  cases = list(
    rumor_case("经典"),
    rumor_case("辟谣第 3 天", debunk = deb(3, 0.1)),
    rumor_case("辟谣第 0 天", debunk = deb(0, 0.1)),
    rumor_case("半信半疑", believe = 0.6, stop = 0.5, forget = list(on = TRUE, days = 5)),
    rumor_case("说得慢", talks = 0.5, days = 365),
    rumor_case("一百万人", N = 1e6, Y0 = 100, talks = 4, debunk = deb(5, 0.02))
  )
)

# 僵尸
zombie_case <- function(name, ...) {
  s <- zombie_defaults(); s$days <- 120; ch <- list(...)
  for (k in names(ch)) s[[k]] <- ch[[k]]
  r <- run_zombie(s); w <- whole(r)
  list(name = name, settings = s, summary = summarize_zombie(r, s),
       series = list(day = w$time, S = w$S, I = w$I, Z = w$Z, R = w$R, bitten = w$bitten))
}
zombie <- list(
  formula_06 = zombie_bitten_formula(1, 0.6),
  cases = list(
    zombie_case("默认"),
    zombie_case("人打赢六成", win = 0.6, days = 365),
    zombie_case("会复活", win = 0.6, rise = list(on = TRUE, days = 10)),
    zombie_case("解药", cure = list(on = TRUE, start = 10, rate = 0.05)),
    zombie_case("集中消灭", strike = list(on = TRUE, start = 10, every = 5, kill = 0.5)),
    zombie_case("马上变", latent = 0, win = 0.45, meet = 2),
    zombie_case("全都用上", rise = list(on = TRUE, days = 10), cure = list(on = TRUE, start = 20, rate = 0.1),
                strike = list(on = TRUE, start = 15, every = 7, kill = 0.8))
  )
)

# 蚊子
vector_case <- function(name, disease = "dengue", ...) {
  s <- vector_defaults(disease); ch <- list(...)
  for (k in names(ch)) s[[k]] <- ch[[k]]
  r <- run_vector(s); w <- whole(r)
  if (s$days > 365) w <- w[w$time %% 5 == 0, ]
  m <- summarize_vector(r, s)
  list(name = name, settings = s, summary = m,
       series = list(day = w$time, Sh = w$Sh, Eh = w$Eh, Ih = w$Ih, Rh = w$Rh, Sv = w$Sv, Ev = w$Ev, Iv = w$Iv, M = w$M, cases = w$cases))
}
ctl <- function(water = FALSE, spray = FALSE, net = FALSE, e = 0.3, start = 30)
  list(start = start, water = list(on = water, effect = e), spray = list(on = spray, effect = e), net = list(on = net, effect = e))
vector <- list(
  cases = list(
    vector_case("登革热"),
    vector_case("疟疾", "malaria"),
    vector_case("清积水", control = ctl(water = TRUE)),
    vector_case("喷药", control = ctl(spray = TRUE)),
    vector_case("蚊帐", control = ctl(net = TRUE)),
    vector_case("全都用上", control = ctl(TRUE, TRUE, TRUE, 0.5, 60)),
    vector_case("三年", days = 1095),
    vector_case("没有潜伏期", latent = 0, immune = FALSE)
  )
)

# 糖尿病
ncd_case <- function(name, fixed_ages = FALSE, ...) {
  s <- ncd_defaults(); ch <- list(...)
  for (k in names(ch)) s[[k]] <- ch[[k]]
  r <- run_ncd(s, fixed_ages = fixed_ages)
  b <- ncd_by_age(r)
  list(name = name, settings = s, fixed_ages = fixed_ages, summary = summarize_ncd(r),
       series = list(year = r$year, D = r$D, P = r$P, adults = r$adults, total = r$total, new_D = r$new_D,
                     deaths = r$deaths, extra_deaths = r$extra_deaths),
       by_age = list(start = b$D[b$year == r$year[1]], end = b$D[b$year == r$year[nrow(r)]]))
}
cal <- ncd_calibrate(ncd_china, 2)
ncd <- list(
  calibrate = list(up = cal$up, prog = cal$prog, p_line = cal$p_line, d_line = cal$d_line),
  cases = list(
    ncd_case("默认"),
    ncd_case("到 2100 年", end = 2100),
    ncd_case("人口不变老", fixed_ages = TRUE),
    ncd_case("两成参加干预", lifestyle = list(on = TRUE, start = 2027, cover = 0.2, effect = 0.51)),
    ncd_case("都参加干预", lifestyle = list(on = TRUE, start = 2027, cover = 1, effect = 0.51)),
    ncd_case("全民预防", prevent = list(on = TRUE, start = 2030, effect = 0.2), end = 2070),
    ncd_case("风险三倍", rr_death = 3)
  )
)

fixture <- list(generated = today, note = "R 版 (deSolve lsoda) 算的结果, tools/health-more.R 生成",
                school = school, rumor = rumor, zombie = zombie, vector = vector, ncd = ncd)
write_json(fixture, file.path(out, "tests/fixtures/health-more-r.json"), digits = 8, auto_unbox = TRUE, null = "null", na = "null")
cat("写好了: js/health/school-data.js、js/health/ncd-data.js、tests/fixtures/health-more-r.json\n")
