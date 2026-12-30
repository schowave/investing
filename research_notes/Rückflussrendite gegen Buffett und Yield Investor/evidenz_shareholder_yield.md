# Empirical evidence on yield-based and shareholder-yield equity strategies and their refinements

Status: December 2026. Reading aid for the report writer: each finding carries a verification tag.
`[primary]` = read on the primary page/abstract; `[summary]` = taken from a search-result summary of the linked
page, not checked against the full text (numbers plausible but should be treated as indicative). All backtest
returns are gross of costs unless stated otherwise. "US-only" and "pre-publication" are marked where they apply.

## 1. Dividend yield alone versus net payout yield / total shareholder yield

### Takeaway

Across every source found, a payout measure that includes buybacks (and ideally nets out issuance) sorts returns better than dividend yield alone; the US edge of the top decile is on the order of 1-3 percentage points per year over very long samples, gross of costs. Outside the US the picture is more mixed (dividends still work in Europe and Japan, combined yield works best in Asia ex Japan and emerging markets), and the live record after 2013 of the best-known shareholder-yield product is behind the S&P 500.

### Cited Findings

- Boudoukh, Michaely, Richardson, Roberts (Journal of Finance 2007, 62(2), 877-915): US, 1926-2003. Time-series predictive regressions have R-squared of 8.0% and 9.1% for payout and net payout yield, an increase of 45% and 65% over dividend yield; the paper argues the decline of dividend-yield predictability is "vastly overstated" once repurchases are counted, and that payout yield carries cross-sectional information beyond dividend yield (high-minus-low payout yield is a priced factor). `[summary of primary]` — [NBER w10651](https://www.nber.org/papers/w10651); [published version](https://finance.wharton.upenn.edu/~mrrobert/resources/Publications/PayoutPredJF2007.pdf)
- Contested interpretation: Larrain and Yogo argue that variation in net payout yield mostly reflects expected cash-flow growth rather than discount rates, i.e. a high net payout yield is partly a forecast of lower payout growth, not only of higher returns. `[summary]` — [Boston Fed WP 05-18](https://www.bostonfed.org/-/media/Documents/Workingpapers/PDF/wp0518.pdf)
- O'Shaughnessy Asset Management: US (CRSP), 1927-2011, equal-weighted deciles, annual rebalance. Top decile by shareholder yield (dividend + buyback yield) 13.12% p.a. versus 11.72% for the top dividend-yield decile and 10.37% for all US stocks. Gross of costs, equal weighting tilts to small caps. `[summary]` — [OSAM commentary](https://www.osam.com/Commentary/why-us-investors-should-look-beyond-dividend-yield); [Validea summary](https://blog.validea.com/osam-shareholder-yield-surpasses-dividend-yield/)
- Faber's definition adds debt paydown: Shareholder Yield = Dividend Yield + Buyback Yield + Debt Paydown Yield. `[summary]` — [AAII Journal](https://www.aaii.com/journal/article/12915-shareholder-yield-works-on-wall-street-as-a-value-measure)
- S&P Global Market Intelligence (2019), multi-region long-short backtest: annualized long-short return of the combined shareholder-yield signal ranges from 6.3% to 12.6% across regions; in Japan dividend yield works best, in developed Asia ex Japan and emerging markets the combined shareholder yield was most effective. Long-short, gross, sample ends before 2020. `[summary]` — [S&P Global](https://www.spglobal.com/marketintelligence/en/news-insights/research/looking-beyond-dividend-yield-finding-value-in-cash-distribution-strategies)
- Verdad (Satterthwaite, Oct 2024, "Buybacks for US, Dividends for EU"), about 24,000 companies scored monthly: dividend yield spreads returns poorly among US stocks but works for international ex-EM stocks; net repurchase yield spreads forward 12-month returns well in both, slightly more linearly in the US; combined shareholder yield "does a relatively good job of spreading returns in a linear fashion, both in the US and abroad". Also: any screen that includes dividends yields far less diversified portfolios. `[summary, secondary write-ups]` — [The Idea Farm](https://theideafarm.com/portfolio-management/buybacks-for-us-dividends-for-eu/); [Morningstar](https://www.morningstar.com/stocks/why-total-shareholder-yield-matters-more-than-dividends)
- MSCI: a total-yield (dividend + buyback) portfolio delivered a consistent positive active return without significant sector biases in US and global universes; buyback yield falls below dividend yield in stressed years because firms protect dividends and cut buybacks. Hypothetical index backtest. `[summary]` — [MSCI](https://www.msci.com/research-and-insights/blog-post/how-a-shift-toward-buybacks-affected-yield-strategies)
- Solactive: a pure net-payout-yield portfolio returned 5.05% annualized versus 2.22% for its dividend-yield counterpart; with income and payout-stability filters the gap narrows to 5.68% versus 3.32%. Sample period and universe not captured in my reading. `[summary]` — [Solactive](https://solactive.com/?p=47418)
- Morningstar caveats: shareholder yield has high turnover because buybacks fluctuate year to year, and very high yields can flag an impaired business. `[summary]` — [Morningstar](https://www.morningstar.com/funds/what-is-shareholder-yield)
- Post-2010 live evidence, US: Cambria Shareholder Yield ETF (SYLD; about 100 stocks selected on dividends, buybacks, debt paydown; inception 13 May 2013). Factsheet shows cumulative price return since inception of 291.09% versus 426.45% for the S&P 500 TR (as-of date not captured). Trailing to early Feb 2026: 1 year 10.95% versus 10.93% mid-cap value category; 3 years 7.21% p.a. versus 10.32% for the category. `[summary]` — [Cambria SYLD](https://cambriafunds.com/syld); [SYLD factsheet](https://www.cambriafunds.com/assets/docs/SYLD-FactSheet.pdf); [Yahoo Finance performance](https://sg.finance.yahoo.com/quote/SYLD/performance)

### Inferences

- The robust part is the direction (payout including buybacks, net of issuance, beats dividends alone as a sorting variable); the size (1.4 pp in OSAM's deciles) is an equal-weighted, gross, largely pre-publication US number and should be haircut (see section 9: 26-58% decay).
- The investor's "return to the shareholder" definition (dividends + net buybacks + debt paydown) is in line with the best-supported definition. The evidence does not say that adding a growth term improves it (section 6).
- SYLD lagging the S&P 500 since 2013 is mostly a statement about value/mid-cap versus US mega-cap growth in that decade, not about shareholder yield versus dividend yield; against its style category it is roughly in line over 1 year and behind over 3 years. A shareholder-yield strategy should be judged against a value/dividend benchmark, not a cap-weighted growth-heavy index.
- Regional split matters for the investor's rules: where buybacks are rare or tax-disfavoured (parts of Europe, Japan historically), dividend yield carries most of the signal; where issuance is common (Asia ex Japan, EM), the net-issuance leg does the work.

### Gaps

- Exact decile tables from Faber's "Shareholder Yield" (2013) and O'Shaughnessy's "What Works on Wall Street" (4th ed.) were not retrieved; the 1927-2009 figures referenced in secondary blogs could not be confirmed.
- No peer-reviewed study with a clean post-2010 out-of-sample test of dividend yield versus net payout yield outside the US was found. The Verdad note is the closest and was read only through secondary write-ups.
- The marginal contribution of the debt-paydown leg in isolation (versus dividend + net buyback only) was not found in a quantified, sourced form.

## 2. Net issuance/dilution, debt paydown, stock-based compensation

### Takeaway

Net share issuance is one of the strongest and most replicated negative return predictors in the US after 1970 and holds in 41 non-US countries; the signal should be measured from the change in split-adjusted share count, not from gross buyback cash, because roughly a third of repurchased shares merely offset equity-compensation dilution.

### Cited Findings

- Pontiff and Woodgate (Journal of Finance 2008, 63(2), 921-945), US: post-1970 share issuance is a strong cross-sectional predictor of returns, with more statistical significance than size, book-to-market or momentum; pre-1970 there is no statistically significant predictive ability for most holding periods. Results hold after excluding data used in earlier repurchase, SEO and merger studies. `[summary of abstract]` — [RePEc](https://ideas.repec.org/a/bla/jfinan/v63y2008i2p921-945.html)
- Fama and French: strong negative relation between net share issues and average returns 1963-2005, but not 1927-1963. `[summary]` — [Average returns, B/M, and share issues](https://www.ivey.uwo.ca/cmsmedia/3775563/average_returns_bm_and_share_issues_2007_4.pdf)
- The measure used in this literature is the change in split-adjusted shares outstanding ("composite measure of net stock issuance"), a strong negative predictor in the cross-section. `[summary]` — [NBER w15948](https://nber.org/system/files/working_papers/w15948/w15948.pdf)
- McLean, Pontiff and Watanabe (JFE 2009, 94(1), 1-17), 41 non-US countries: issuance predicts cross-sectional returns internationally. Outside the US the effect is driven more by low returns after share creation, in the US more by positive returns after repurchases; predictability is stronger in countries with more issuance activity, more developed markets and stronger investor protection. `[summary of abstract]` — [RePEc](https://ideas.repec.org/a/eee/jfinec/v94y2009i1p1-17.html)
- Stock-based compensation: in a ten-year sample of selected Fortune 100 companies, about one third (36.9%) of repurchased shares reversed share-count dilution from equity compensation. `[summary]` — [Harvard Law School Forum on Corporate Governance](https://corpgov.law.harvard.edu/2019/10/30/dilution-disclosure-equity-compensation-and-buybacks)
- Practitioner rule: net out dilution before crediting buyback yield, by comparing share-count snapshots rather than cash spent. Informal source. `[summary]` — [DQYDJ](https://dqydj.com/?p=19764)
- Buybacks are pro-cyclical and are cut before dividends in stress. `[summary]` — [MSCI](https://www.msci.com/research-and-insights/blog-post/how-a-shift-toward-buybacks-affected-yield-strategies)

### Inferences

- For a strategy universe that is heavy in non-US and emerging-market names, the evidence points to the penalty for dilution (share creation) as the more reliable half of "net buyback yield"; the reward for repurchases is mainly a US finding.
- Net buyback yield computed from share-count change automatically accounts for SBC; computed from cash-flow-statement repurchases it overstates the return to shareholders by roughly the SBC offset (about a third in the large-cap US sample). Share-count data needs split/ADR-ratio adjustment to avoid false signals.
- Because issuance works better where investor protection is strong, an issuance signal in weak-governance markets is less tested, not necessarily absent.

### Gaps

- Daniel and Titman (2006, "Market Reactions to Tangible and Intangible Information", composite issuance) could not be retrieved; no sourced effect size is given here.
- No sourced, quantified evidence was found for debt paydown as a stand-alone return predictor (the related net-external-financing and net-debt-issuance literature was not retrieved).
- No study was found that directly measures how much SBC distorts buyback-yield sorts in return terms.

## 3. Value measures that combine best with yield

### Takeaway

In long US samples enterprise multiples (EBIT/TEV, EBITDA/TEV) were the best single value metric, but they ranked last in 2012-2015; current practice at quant houses is a composite of several measures that already includes net payout yield.

### Cited Findings

- Gray and Vogel (Journal of Portfolio Management 2012), US, 1971-2010: EBITDA/TEV is the best valuation metric as an investment strategy relative to the others tested; EBIT/TEV gives nearly identical results. `[summary of primary]` — [Analyzing Valuation Measures](https://alphaarchitect.com/wp-content/uploads/2022/11/AAJPMFall12AnalyzingValuationMeasures.pdf)
- Alpha Architect summary, US, 1964-2011: value portfolios on EBIT/TEV earn a CAGR of 14.55%, the closest competitor EBITDA/TEV 13.72%. Gross of costs; "Quantitative Value" (Gray and Carlisle) reports consistent results. `[summary]` — [Alpha Architect](https://alphaarchitect.com/2014/10/quantitative-value-research-a-summary-of-various-value-metrics-1013/)
- Out-of-sample caveat: in the 2012-2015 update enterprise multiples came in last among the metrics. `[summary]` — [Alpha Architect update](https://alphaarchitect.com/2016/04/06/update-on-the-valuation-metric-horserace-2012-2015/)
- Loughran and Wellman's enterprise-multiple effect holds with EBIT instead of EBITDA (Crawford, Gray, Vogel 2019). `[summary]` — [Why Do Enterprise Multiples Predict Expected Stock Returns?](https://alphaarchitect.com/wp-content/uploads/2022/11/AAJPMNov19WhyDoEnterpriseMultiplesPeredictExpectedScotckReturns.pdf)
- Robeco's value definition (Blitz and Hanauer 2021, "Resurrecting the value premium") is a composite of R&D-adjusted book-to-market, EBITDA/EV, cash flow/price and net payout yield (NPY). `[summary]` — [Robeco](https://www.robeco.com/en-uk/insights/2023/09/double-delight-seizing-the-dual-discount-in-emerging-markets)

### Inferences

- A single-metric ranking is fragile across decades (best 1971-2010, worst 2012-2015). A composite that averages enterprise yield, cash-flow yield and net payout yield is the defensible choice; the investor's score already contains the NPY leg, so the missing legs are an enterprise earnings yield and a cash-flow yield.
- Adding EBIT/EV to a yield score also covers companies that return little cash but are cheap, which a pure payout score cannot rank.

### Gaps

- Greenblatt's "Magic Formula" (EBIT/EV plus ROIC) effect sizes and its out-of-sample record were not retrieved; nothing sourced is asserted here.
- Free-cash-flow yield as a stand-alone sort (effect size, sample) was not retrieved, nor the international enterprise-multiple evidence beyond the existence of an Alpha Architect article on it.

## 4. Quality and safety overlays; dividend growth versus high yield; low volatility

### Takeaway

The best-documented overlays are profitability (gross profits to assets) and financial-strength screens (F-Score), plus avoiding the extreme-yield, high-payout bucket: in 96 years of S&P 500 data the second-highest yield quintile beat the index more often than the highest, and dividend growers beat plain payers by about 1 pp a year with lower volatility, while cutters lost money.

### Cited Findings

- Yield quintiles, S&P 500, 1930-2025 (Wellington/Hartford Funds, data to 31 Dec 2025): the second quintile beat the S&P 500 in 6 of 10 periods (decades; last period Jan 2020-Dec 2025), every other quintile including the highest-yield one in 5 of 10. By decade the highest quintile beat the index in the 1940s, 1960s, 1970s, 1980s and 2000s and lagged in the 1930s, 1950s, 1990s, 2010s and 2020-2025; the two lowest-yield quintiles are the ones that beat the index in 2020-2025. `[primary; decade flags derived from the page's Figure 5]` — [Hartford Funds, The Power of Dividends](https://www.hartfordfunds.com/insights/market-perspectives/equity/the-power-of-dividends.html)
- Payout ratio, Russell 1000, 1983-2025: highest-yield quintile 72% versus 49% for the second quintile in the text; the chart label on the same page says 74% and 41% (internal inconsistency on the source page). `[primary]` — [Hartford Funds](https://www.hartfordfunds.com/insights/market-perspectives/equity/the-power-of-dividends.html)
- Dividend policy, S&P 500 stocks, 1973-2025 (Ned Davis Research/Hartford): growers and initiators 10.22% p.a. (beta 0.89, standard deviation 15.97%); all payers 9.20% (0.94, 16.71%); no change in policy 6.87% (1.02, 18.45%); non-payers 4.21% (1.18, 21.91%); cutters and eliminators -0.96% (1.22, 24.80%); equal-weighted S&P 500 7.74% (1.00, 17.55%). Note: classification uses the policy change in the same period as the return (not an investable ex-ante sort). `[primary]` — [Hartford Funds](https://www.hartfordfunds.com/insights/market-perspectives/equity/the-power-of-dividends.html)
- Dividend-cut risk, US, 2013-2026: 18% of the highest-yield quintile (median yield 5.3%) cut the dividend by 25% or more in the following fiscal year, versus 4-5% of the middle groups; the highest-yield group beat the middle group in only 6 of 13 years. Non-peer-reviewed dataset. `[summary]` — [IEEE DataPort](https://ieee-dataport.org/documents/high-dividend-yield-traps-returns-and-dividend-cuts-highest-yielding-us-stocks-2013-2026)
- MSCI: there is a yield premium, but screens that exclude extremely high payout ratios or negative earnings gave better resilience. `[summary]` — [MSCI, Beware high dividend yield traps](https://www.msci.com/research-and-insights/blog-post/beware-high-dividend-yield-traps)
- Novy-Marx, gross profitability (US; NBER w15940, published JFE 2013): gross profits-to-assets has roughly the same power as book-to-market in predicting the cross-section of average returns; it has the largest Fama-French three-factor alpha of the quality measures, especially among large caps. `[summary of abstract]` — [NBER w15940](https://www.nber.org/papers/w15940)
- Novy-Marx, "The Quality Dimension of Value Investing": strategies that measure quality by F-Score or gross profitability, combined with value, "dramatically outperformed" traditional value; gross profitability subsumes most of the power of the other quality measures. `[summary]` — [Novy-Marx](https://mysimon.rochester.edu/novy-marx/research/QDoVI.pdf)
- Piotroski F-Score decay: a 2025 Cardiff dissertation finds the traditional portfolio-level profitability of the F-Score has diminished while its predictive content persists. International evidence exists (Walkshäusl 2020), details not verified. `[summary]` — [Cardiff thesis](https://orca.cardiff.ac.uk/id/eprint/189413/1/thesis-1616442.pdf); [Walkshäusl 2020](https://epub.uni-regensburg.de/44019/1/Walksh%C3%A4usl2020_Article_PiotroskiSFSCOREInternationalE.pdf)
- Contested: the q-factor model prices gross-profitability portfolios only because it conflates earnings profitability with post-earnings-announcement drift (Novy-Marx 2015). `[summary]` — [NBER w20985](https://www.nber.org/papers/w20985.pdf)
- Low volatility combined with payout and momentum: the "Conservative Formula" (van Vliet and de Koning 2016; Blitz and van Vliet, Journal of Portfolio Management) ranks on low volatility, momentum and shareholder (net payout) yield; a secondary source cites 15.1% compounded p.a. in the US since 1929, gross of costs and taxes; net returns are estimated 0.3-0.8 pp lower in international developed markets. Returns were higher with lower volatility in each tested market. `[summary; return figure not verified against the paper]` — [Wikipedia, Conservative Formula Investing](https://en.wikipedia.org/wiki/Conservative_Formula_Investing); [Quant Investing](https://www.quant-investing.com/blog/how-and-why-to-implement-the-conservative-formula-in-your-portfolio/)

### Inferences

- The edge of the second over the first yield quintile is small in hit-rate terms (6 versus 5 of 10 decades). The strong evidence is on the mechanism: the top bucket carries a payout ratio of roughly 70-75% and about four times the cut frequency, and cutters are the group with catastrophic returns. A payout-sustainability cap and a cut penalty are better supported than a blanket cap on yield.
- The grower/payer/cutter table has look-ahead in the classification; it supports "avoid likely cutters", not "buy past growers" as a stand-alone alpha source.
- Yield and low volatility overlap heavily; the conservative-formula evidence suggests the combination low risk + payout yield + momentum is what works, which is a different structure from yield + growth.
- 2020-2025 is a period in which high dividend yield lagged the cap-weighted index in the US (both top quintiles failed to beat the S&P 500), which sets the base rate for any yield strategy's recent record.

### Gaps

- Accruals (Sloan), Altman Z and Beneish M as overlays: no sourced effect sizes were retrieved in this pass.
- ROIC as a stand-alone quality factor: not retrieved.
- Exact quintile CAGRs from the Hartford/Wellington study (only beat-the-index flags were extracted) and decile-level results (highest decile versus second decile) were not found in a primary source.
- Primary Blitz and van Vliet paper tables (US 1929-2016, Europe, Japan, EM) were not read.

## 5. Momentum and trend overlays on value and yield

### Takeaway

Value and momentum premia exist in every market studied and are negatively correlated, so the combination beats either alone on risk-adjusted terms; this is among the most robust findings in the field. A specific, quantified result that a simple momentum filter reduces drawdowns of a yield portfolio was not found in this pass.

### Cited Findings

- Asness, Moskowitz and Pedersen (Journal of Finance 2013, 68(3), 929-985), eight markets and asset classes (individual stocks in US, UK, continental Europe, Japan; plus indices, currencies, bonds, commodities), data January 1972 to July 2011: "consistent and ubiquitous evidence of value and momentum return premia across all the markets"; value and momentum are negatively correlated within and across asset classes; an equal-weighted combination is immune to liquidity risk and generates substantial abnormal returns. `[summary of primary]` — [paper](https://pages.stern.nyu.edu/~lpederse/papers/ValMomEverywhere.pdf); [AQR data set](https://www.aqr.com/insights/datasets/value-and-momentum-everywhere-original-paper-data)
- Summary of the same paper: the value-momentum combination outperforms either alone in risk and return in every market studied. `[summary]` — [Chicago Booth Review](https://www.chicagobooth.edu/review/better-bet)
- Momentum is absent in Japan (Fama and French 2012, developed markets, Nov 1989-Mar 2011) and generally fails in emerging markets in one study (Cakici, Tang, Yan 2016), while an earlier study finds it in all EM regions except Eastern Europe (Cakici, Fabozzi, Tan 2013, 1990-2011). `[summary]` — [CFA Institute digest of Fama-French 2012](https://rpc.cfainstitute.org/research/cfa-digest/2012/11/size-value-and-momentum-in-international-stock-returns-digest-summary); [Cakici, Tang, Yan](https://ideas.repec.org/a/eee/jimfin/v69y2016icp179-204.html); [Cakici, Fabozzi, Tan](https://ideas.repec.org/a/eee/ememar/v16y2013icp46-65.html)
- Momentum is one of the three legs of the Conservative Formula alongside low volatility and net payout yield (section 4). `[summary]` — [Wikipedia](https://en.wikipedia.org/wiki/Conservative_Formula_Investing)
- Recent warning: in Q2 2026 momentum was the strongest factor in most regions and the unusually large gap between winners and losers "continues to suggest elevated reversal risk". `[summary]` — [WisdomTree Q2 2026](https://www.wisdomtree.com/ie/insights/blog/looking-back-at-equity-factors-in-q2-2026-with-wisdomtree)

### Inferences

- For a ranking strategy the supported use of momentum is as an additional score component or as an exclusion of the worst 6-12 month losers (value/yield traps), not as a market-timing switch.
- Momentum evidence is weakest exactly where a yield strategy may be concentrated (emerging markets, Japan), so the expected benefit there is smaller and contested.
- A momentum leg raises turnover; the net benefit depends on costs that the cited backtests exclude.

### Gaps

- The correlation (commonly quoted near -0.5) and the Sharpe ratios of the 50/50 combination from Asness et al. were not confirmed from the text.
- No sourced study was found that isolates the drawdown reduction from a 6-12 month momentum or trend filter on a dividend/shareholder-yield portfolio. Alpha Architect's value+momentum material was not retrieved.

## 6. Expected-return models of the form yield + growth

### Takeaway

The yield leg is observable and persistent; the growth leg is the weak point. Long-run earnings growth shows no persistence beyond chance, analyst long-term forecasts are too optimistic, and analyst optimism alone inflates implied expected returns by about 2.8 percentage points, which is as large as the premium the models try to measure.

### Cited Findings

- Chan, Karceski and Lakonishok (Journal of Finance 2003, 58(2), 643-684), US: no persistence in long-term earnings growth beyond chance and low predictability even with many predictors; only about 10% of firms grow above 18% p.a. over ten years; sales growth shows some persistence, earnings growth essentially none; IBES long-term growth forecasts are overly optimistic and add little predictive power; "valuations that assume persistently high growth over prolonged periods rest on shaky foundations". `[summary of abstract]` — [NBER w8282](https://www.nber.org/papers/W8282)
- Easton and Sommers (Journal of Accounting Research 2007, 45(5), 983-1015), US: analyst optimism biases the implied expected rate of return upward by about 2.84%, roughly the size of the equity premium estimated in earlier implied-cost-of-capital studies; differences in optimism across samples mechanically create differences in implied expected returns. `[summary]` — [RePEc](https://econpapers.repec.org/RePEc:bla:joares:v:45:y:2007:i:5:p:983-1015)
- Easton and Monahan (2005) examine seven implied-cost-of-capital estimates and conclude most are compromised by bias and inaccuracy of analyst forecasts; Wang (2013) attributes spurious correlations also to functional-form assumptions. `[summary, cited in secondary source]` — [Stern working paper citing these](https://www.stern.nyu.edu/sites/default/files/assets/documents/con_038361.pdf)
- Net payout yield itself partly forecasts cash-flow growth (Larrain and Yogo): a high payout yield tends to be followed by lower payout growth. `[summary]` — [Boston Fed WP 05-18](https://www.bostonfed.org/-/media/Documents/Workingpapers/PDF/wp0518.pdf)

### Inferences

- In a cross-sectional ranking, differences in the growth input between two stocks are mostly noise plus optimism. Adding raw historical or analyst growth to yield one-for-one gives the noisiest input the same weight as the most reliable one and systematically promotes stocks with recent high growth, which then mean-reverts.
- Evidence-consistent handling: shrink growth strongly toward a common value (sector or market nominal growth), cap it at a low ceiling (the 18% for 10 years figure is a top-decile outcome, so any cap far below that is defensible), prefer sales-based or reinvestment-based (ROIC times retention) estimates over earnings growth extrapolation, and never let growth lift a stock above peers by more than the yield difference could.
- The Larrain-Yogo result argues against adding yield and growth as if independent: high payout and high growth are negatively related at the margin.
- Because cross-sample differences in optimism create spurious differences in implied returns, comparing expected returns across countries/sectors with different analyst coverage is especially unreliable.

### Gaps

- Grinold-Kroner and Bogle's decomposition (yield + growth + valuation change) are market-level models; no sourced evidence on their stock-level forecast accuracy was retrieved.
- No sourced estimate of the optimal shrinkage factor or cap for stock-level growth inputs was found; the recommendations above are inferences.
- Fade/mean-reversion speed of profitability and growth (e.g. Fama-French 2000, Nissim-Penman) was not retrieved.

## 7. Emerging-market and non-US value/yield; ADR specifics; withholding tax for a German private investor

### Takeaway

Value is present in essentially every emerging and developed region studied, and local (not global) factors explain EM returns better, but the claim that the premium is larger in EM than in developed markets rests on secondary statements rather than on a head-to-head estimate found here. For a German private investor, foreign withholding tax is creditable only up to the treaty rate (typically 15%), and reclaiming the excess is usually worthwhile only above roughly EUR 100 per country and year.

### Cited Findings

- Cakici, Fabozzi and Tan (Emerging Markets Review 2013), stock-level data 1990-2011: strong evidence of a value effect in all emerging regions and of momentum in all but Eastern Europe; local factors perform much better than global ones, indicating market segmentation. `[summary of abstract]` — [RePEc](https://ideas.repec.org/a/eee/ememar/v16y2013icp46-65.html)
- Cakici, Tang and Yan (Journal of International Money and Finance 2016): the value effect exists in all emerging markets except Brazil and is robust across periods and market conditions; size and momentum generally fail in EM. `[summary of abstract]` — [RePEc](https://ideas.repec.org/a/eee/jimfin/v69y2016icp179-204.html)
- Fama and French (JFE 2012), North America, Europe, Japan, Asia Pacific, Nov 1989-Mar 2011: value premiums in all four regions which, except in Japan, decrease with size (larger in small caps); no size premium; momentum everywhere except Japan. `[summary of abstract]` — [RePEc](https://ideas.repec.org/a/eee/jfinec/v105y2012i3p457-472.html); [CFA Institute digest](https://rpc.cfainstitute.org/research/cfa-digest/2012/11/size-value-and-momentum-in-international-stock-returns-digest-summary)
- Robeco (2023), sample Jan 1996-Jul 2023: emerging markets trade at a valuation discount to developed markets, at levels last seen 20 years earlier; annual changes in relative valuation explain over 75% of the variation in EM-versus-DM performance; "quant factors are particularly effective in emerging markets" (Blitz). `[summary]` — [Robeco, dual discount](https://www.robeco.com/en-uk/insights/2023/09/double-delight-seizing-the-dual-discount-in-emerging-markets); [Robeco, alpha and beta of EM](https://www.robeco.com/en-us/insights/2023/08/the-alpha-and-beta-of-emerging-markets-equities)
- Shareholder-yield in EM: S&P Global's regional backtest found the combined shareholder yield the most effective payout signal in developed Asia ex Japan and emerging markets. `[summary]` — [S&P Global](https://www.spglobal.com/marketintelligence/en/news-insights/research/looking-beyond-dividend-yield-finding-value-in-cash-distribution-strategies)
- Issuance outside the US: the return effect comes mainly from low returns after share creation and is stronger where investor protection and market development are higher. `[summary]` — [McLean, Pontiff, Watanabe](https://ideas.repec.org/a/eee/jfinec/v94y2009i1p1-17.html)
- German withholding tax: for most countries the foreign tax creditable against Abgeltungsteuer is capped at the treaty rate of 15% (examples: USA 30% national, 15% treaty, 15% creditable; Belgium 30%/15%; Canada 25%/15%; France 12.8% national). Reclaiming the excess is generally worthwhile from about EUR 100 per country and year; fees, postage and translation costs apply, and many private investors forgo the refund. `[summary]` — [Finanztip](https://finanztip.de/indexfonds-etf/quellensteuer/); [Stiftung Warentest](https://www.test.de/Quellensteuer-auf-auslaendische-Aktien-So-holen-Anleger-am-meisten-raus-5352586-0/); [Finanzfluss](https://www.finanzfluss.de/geldanlage/quellensteuer/)
- ADRs: the Bundestag research service has a paper on the tax treatment of ADRs describing the roles of depositary and custodian bank. `[summary; content not read]` — [Bundestag WD 4-191/18](https://www.bundestag.de/resource/blob/588986/804069ee22fb08d7e80de16ff14f3277/WD-4-191-18-pdf.pdf)

### Inferences

- A ranking on gross dividend yield overstates the German investor's return in high-withholding countries. The score should use dividend yield net of non-creditable withholding tax (national rate minus the creditable 15%, unless reclaimed); buyback and debt-paydown legs are not affected, which tilts the after-tax ranking toward buyback-heavy payers in high-withholding jurisdictions.
- Local factors beating global ones in EM implies ranking within country or region (or adjusting for a country discount) rather than ranking raw yields globally, otherwise the top ranks are a country bet (cheap, high-yield countries) rather than a stock selection.
- Since over 75% of EM-versus-DM performance variation is a valuation change, a concentrated EM-heavy portfolio's result over a few years is dominated by the country/region re-rating, not by the stock-level rule.

### Gaps

- No head-to-head, sourced estimate of the size of the value or shareholder-yield premium in EM versus DM (in % p.a.) was found; statements that EM premia are "more pronounced" come from secondary literature.
- Country-specific withholding rates and creditable amounts for typical EM/ADR domiciles (Brazil, Taiwan, China/Hong Kong H-shares, India, South Korea, South Africa), ADR depositary fees, and the treatment of Brazilian interest on equity were not found; the BZSt list of creditable foreign withholding taxes should be consulted directly.
- No evidence was retrieved on ADR/GDR-specific return effects (premium/discount, delisting risk, sanctions risk).

## 8. Portfolio construction

### Takeaway

Practitioner backtests (US, 1970-2016, gross of costs) favour concentrated (about 30-50 names), equal-weighted, more frequently rebalanced value portfolios over diversified, value-weighted, annually rebalanced ones by about 2-3 percentage points a year, at the price of higher tracking error; these numbers come from one firm with a matching product and exclude costs.

### Cited Findings

- Alpha Architect (2016), US, 1970-2016: more concentration, more frequent rebalancing and equal weighting each tended to raise returns. A 50-stock, monthly rebalanced value portfolio earned 17.01% CAGR versus 13.97% for a 500-stock, annually rebalanced one; a 50-stock portfolio with a 3-month hold beat a 200-stock value-weighted one by 2.40% a year. Gross of transaction costs; higher tracking error. `[summary; page itself returned HTTP 403]` — [Alpha Architect, How portfolio construction affects value funds](https://alphaarchitect.com/2016/05/13/how-portfolio-construction-affects-value-funds/)
- Diversification benefit shrinks quickly beyond roughly 50 names; a "sweet spot" of about 30-50 stocks is suggested. `[summary]` — [Alpha Architect, How many stocks should you own](https://alphaarchitect.com/2014/09/how-many-stocks-should-you-own-the-costs-and-benefits-of-diversification/)
- Concentrated value and momentum portfolios beat diversified ones more reliably over long horizons mainly because their historical mean returns were higher; adding stocks does not substantially raise the odds of beating the market for these factors. `[summary]` — [Alpha Architect, portfolio construction and reliability of outcomes](https://alphaarchitect.com/2021/04/how-portfolio-construction-impacts-the-reliability-of-outcomes/)
- Value premiums are larger among small stocks in three of four developed regions (Fama and French 2012). `[summary]` — [RePEc](https://ideas.repec.org/a/eee/jfinec/v105y2012i3p457-472.html)
- Screens that include dividends produce far less diversified portfolios than screens without them (Verdad). `[summary]` — [Morningstar](https://www.morningstar.com/stocks/why-total-shareholder-yield-matters-more-than-dividends)
- Shareholder-yield portfolios have high turnover because buyback activity fluctuates. `[summary]` — [Morningstar](https://www.morningstar.com/funds/what-is-shareholder-yield)
- Transaction-cost order of magnitude for a simple quarterly formula strategy in international developed markets: 0.3-0.8 pp per year. `[summary]` — [Wikipedia, Conservative Formula Investing](https://en.wikipedia.org/wiki/Conservative_Formula_Investing)

### Inferences

- Much of the backtested gain from equal weighting and concentration is small-cap exposure (value premia are larger in small caps); for a private investor that part is real but comes with wider spreads, and it does not transfer to a large-cap or ADR universe.
- The comparison portfolio being "concentrated" is itself a reason for it to deviate strongly from a rule-based 30-50 stock portfolio in either direction; concentration raises the dispersion of outcomes, so a concentrated winner is weak evidence of a better rule.
- Because dividend screens concentrate by sector and country, caps per sector and country are a risk control with direct support from the Verdad observation; no sourced evidence was found that such caps raise returns.

### Gaps

- No sourced evidence on score weighting versus equal weighting, on optimal sector/country caps, on sell rules (rank-buffer/hysteresis bands), or on turnover-cost trade-offs for 30- versus 50-stock yield portfolios was found.
- The Alpha Architect article could not be opened; volatility and maximum drawdown by portfolio size are missing.
- No peer-reviewed source on rebalancing frequency for yield strategies was retrieved.

## 9. Evaluation: judging the strategy against one outperforming discretionary portfolio; avoiding overfitting

### Takeaway

One concentrated portfolio beating the strategy over a few years is statistically almost uninformative: at a realistic information ratio of 0.3-0.5 it takes 16-44 years to reach t = 2, wikifolio studies find no average outperformance and low persistence, and published anomalies lose 26% out of sample and 58% after publication, so rules copied from a winner must clear a much higher bar than the backtest suggests.

### Cited Findings

- Rule of thumb (Grinold and Kahn): t-statistic is roughly information ratio times the square root of years; reaching t of about 2 needs roughly (2/IR)^2 years. With IR 1 and one year of record there is a 17% chance the result comes from a manager with no skill. A long-term (over 10 years) information or Sharpe ratio of 0.5 is "worthy of respect". Advisory/commentary sources, not peer-reviewed. `[summary]` — [IFA, How long is long enough](https://www.ifa.com/articles/long_long_enough_-_most_hands_dont_clear_skill); [FA Magazine, Who's got talent](https://www.fa-mag.com/news/-who-s-got-talent-19407.html); [Firstlinks](https://firstlinks.com.au/making-sense-performance-statistics)
- Illustration: an annual alpha of 2% at realistic volatility needs roughly 50-60 years of monthly data for t = 2; the average "winning" fund with 1.04% alpha and 6.44% standard deviation needs 153 years. `[summary]` — [IFA](https://www.ifa.com/articles/numbers_yourself_test_manager_claim_skill)
- Wikifolio, Oehler, Horn and Wendt (International Review of Financial Analysis 2016, 46, 202-210): 1,084 wikifolio certificates issued 2012-2013, factor-model alphas against benchmarks. On average wikifolios do not outperform the market; wikifolios with a geographical focus do better than those without; the best performers earn significant short-term excess returns. `[primary abstract]` — [RePEc](https://ideas.repec.org/a/eee/finana/v46y2016icp202-210.html)
- Wikifolio persistence (University of Basel research summary, authors and date not verified): portfolios with positive returns before becoming investable mostly cannot maintain their performance afterwards; persistence is generally low, in line with mutual-fund research. `[summary; page timed out on fetch]` — [University of Basel](https://app.psychologie.unibas.ch/swe/?p=3334)
- University of Vienna thesis: wikifolios showed a higher average performance than the S&P 500 in its sample period, but the index was not statistically outperformed; time since emission has a slight negative influence on performance. `[summary]` — [Univie thesis](https://utheses-gateway.univie.ac.at/api/document/get/file/73534)
- Further wikifolio literature exists on risk-taking (Scheckenbach, Wimmer, Dorfleitner 2021) and in Review of Managerial Science (2022); contents not verified. — [Uni Bamberg repository](https://fis.uni-bamberg.de/handle/uniba/41492); [Springer](https://link.springer.com/article/10.1007/s11846-022-00560-6)
- McLean and Pontiff (Journal of Finance 2016), 97 US predictors: portfolio returns are 26% lower out of sample and 58% lower post-publication; the 26% is an upper bound on data-mining bias, the remaining 32% is attributed to publication-informed trading. `[summary of primary]` — [McLean and Pontiff](https://www.gwern.net/doc/economics/2016-mclean.pdf)
- Jacobs and Müller: 241 anomalies in 39 markets; results in line with McLean-Pontiff for the US. `[summary; the commonly cited finding that decay is weaker outside the US was not confirmed here]` — [Jacobs and Müller](https://www.wiwi.hu-berlin.de/en/Professorships/bwl/finance/seminars/papers-fin-acc-res-seminars/17s/jacobs.pdf)
- Decay haircut estimates of 25-50%; main predictor of decay is the publication date. `[summary]` — [arXiv 2105.01380](https://arxiv.org/pdf/2105.01380)
- Harvey, Liu and Zhu: at least 316 factors have been tested; a new factor should clear a t-ratio above 3.0, not 2.0. A 2026 NBER paper (Harvey and Sancetta) derives, without assuming the number of tests, a lower bound and again recommends t of at least 3.0. `[summary]` — [NBER w20592](https://nber.org/papers/w20592); [Harvey and Liu, Backtesting](https://people.duke.edu/~charvey/Research/Published_Papers/P120_Backtesting.PDF); [NBER w34898](https://www.nber.org/papers/w34898)
- Bailey and López de Prado, Deflated Sharpe Ratio (Journal of Portfolio Management 2014): corrects the Sharpe ratio for selection bias under multiple testing and for non-normal returns; not controlling for the number of trials gives over-optimistic expectations; backtests almost never report the number of trials. `[summary of abstract]` — [SSRN 2460551](https://papers.ssrn.com/abstract=2460551)

### Inferences

- Worked example with the (2/IR)^2 rule: if the discretionary portfolio beats the strategy by 5 pp a year with 15% tracking error between the two (plausible for a concentrated portfolio versus a 30-50 stock rule set), IR = 0.33 and about 36 years are needed for t = 2, about 81 years for the t = 3 hurdle. A lead over 1-3 years cannot distinguish skill from style exposure or luck.
- The comparison portfolio was selected because it outperforms (the investor noticed it for that reason); among hundreds of social-trading and guru portfolios some will lead by a wide margin by chance. This is the same selection bias the deflated Sharpe ratio corrects for, with "number of trials" = number of portfolios the investor could have picked as a yardstick.
- A sober comparison decomposes the gap first: country/region and sector weights, size, value-versus-growth and momentum exposure, cash level, currency. Only the residual after matching these exposures is a candidate for "better rules". Given section 7 (over 75% of EM-versus-DM variation is valuation change) and section 10 (EM value +21.6 pp in 2025, memory-chip names driving 2026), a region or sector tilt can explain a large gap by itself.
- Benchmark choice: the right yardstick for the rule set is an investable index with the same universe and style (e.g. a global or EM high-dividend/value index), and the discretionary portfolio should be measured against the same yardstick, not the two against each other only.
- Guarding the backtest when adopting ideas: fix the hypothesis before running (the repository's "Offene Fragen" step does this), count every variant tried and report it, demand consistency across sub-periods and regions rather than a better average (matches the existing rule that a lead only on average carries no change), prefer changes with independent published support, haircut backtested gains by at least 26-58%, and hold out the most recent years as an untouched window. A change motivated by the winner's holdings and then validated on the same period in which that winner won is in-sample by construction.

### Gaps

- No study was found that quantifies survivorship bias among wikifolios (share of closed or delisted wikifolios and their returns), and none on performance persistence with effect sizes; the Basel summary could not be opened and its bibliographic details are unverified.
- The 2022 Springer article and the Bamberg/Dorfleitner papers were not readable (redirect to login), so their findings are not reported.
- No source was found on evaluating a rule-based strategy against a single discretionary portfolio specifically; the guidance above is inference from the luck-versus-skill and multiple-testing literature.
- The Probability of Backtest Overfitting (Bailey, Borwein, López de Prado, Zhu) and combinatorial cross-validation were not retrieved.

## 10. Factor performance 2020-2026, globally and in emerging markets

### Takeaway

Value has recovered since November 2020 and was the best factor globally in 2025, with double-digit outperformance in every region and the largest in emerging markets; quality and minimum volatility lagged in 2025 and into 2026, momentum led in the first half of 2026 with elevated reversal risk, and high dividend lagged the US index over 2020-2025. Figures come from index-provider commentaries with differing definitions.

### Cited Findings

- Value drawdown and rebound: the 2018-2020 slump came mainly from growth multiples widening relative to value; the value factor has recovered since the vaccine announcement of November 2020 (Russell 1000 Value beat Growth by 6% on 10 Nov 2020); through December 2023 the valuation spread had shrunk only slightly and had not normalized. `[summary]` — [Robeco, Jan 2024](https://www.robeco.com/en-uk/insights/2024/01/value-investing-the-reports-of-my-death-have-been-greatly-exaggerated)
- 2021-2025: value rebounded sharply and significantly outperformed growth, especially outside the US. `[summary]` — [FA Magazine](https://www.fa-mag.com/news/after-brutal-run-of-underperformance--is-the-value-premium-back-86901.html)
- The value spread remained much wider than its historical average after the rebound (as of early 2023); the spread is described as a strong predictor of subsequent value returns. `[summary]` — [Alpha Architect, Feb 2023](https://alphaarchitect.com/2023/02/dark-winter-value-stocks/)
- 2025, global: value finished as the best-performing factor, followed by momentum and yield. `[summary]` — [Morningstar Indexes](https://indexes.morningstar.com/insights/markets-review/blt102b1255cddffd67)
- 2025, by region (WisdomTree): value outperformed by double digits in all four regions, +15.3% in Europe and +21.6% in emerging markets; growth outperformed in the US but underperformed by double digits in Europe and EM; minimum volatility, size and quality underperformed in all regions despite a quality revival in Q4; in Q4 high-quality dividend growers did particularly well in Europe and EM; EM benefited from a weaker US dollar and cheaper starting valuations. `[summary]` — [WisdomTree Q4 2025](https://www.wisdomtree.com/ie/insights/blog/looking-back-at-equity-factors-in-q4-2025-with-wisdomtree)
- Q4 2025 (FTSE Russell): value continued to outperform, including in the US and emerging markets where it had lagged the quarter before; EM momentum lagged (-1.4% relative in the quarter). `[summary]` — [FTSE Russell Equity Factor Insights Q4 2025](https://www.lseg.com/content/dam/ftse-russell/en_us/documents/market-insights/equity-factor/equity-factor-insights-q4-2025.pdf)
- First half 2026 (WisdomTree Q2 2026 review): MSCI World +9.7% year to date, US +9.9%, Europe +10.7%, emerging markets +23.8%. Momentum was the strongest factor except in Europe (-0.5%). Value posted double-digit outperformance everywhere but Europe (+16.1% globally, +26.3% US, +22.9% EM in one regional version; another version states 24.2% globally and 38.4% in EM, apparently a different measure). WisdomTree attributes much of this to index construction: the EM value index is heavily overweight SK Hynix, and value portfolios rode memory names (Micron, SK Hynix, Samsung). Quality flat to negative everywhere (-0.3% globally, -3.0% Europe); high dividend and minimum volatility gave back early-year gains. `[summary; conflicting figures between regional versions of the same report]` — [WisdomTree Q2 2026](https://www.wisdomtree.com/ie/insights/blog/looking-back-at-equity-factors-in-q2-2026-with-wisdomtree)
- High dividend yield, US, Jan 2020-Dec 2025: the two highest-yield quintiles of the S&P 500 did not beat the index; the two lowest-yield quintiles did. `[primary]` — [Hartford Funds](https://www.hartfordfunds.com/insights/market-perspectives/equity/the-power-of-dividends.html)
- Shareholder yield, US live: SYLD 3-year return 7.21% p.a. versus 10.32% for the mid-cap value category, 1-year 10.95% versus 10.93% (early Feb 2026). `[summary]` — [Yahoo Finance](https://sg.finance.yahoo.com/quote/SYLD/performance)

### Inferences

- 2025 and the first half of 2026 were a very favourable environment for value outside the US and especially in EM. A concentrated discretionary value portfolio with EM/non-US and cyclical or semiconductor exposure would have looked exceptional in exactly this window, independent of skill; a quality-filtered, lower-risk dividend strategy sits on the factors that lagged in the same window (quality, minimum volatility, high dividend).
- The strategy's lag is therefore at least partly explained by which factors it loads on, and those factor returns are known to rotate; this argues for attribution before rule changes, and against relaxing quality filters because quality lagged for 18 months.
- "Value" index returns in EM in 2026 were driven by a few memory-chip stocks, so even factor-index comparisons for this period carry single-name concentration.

### Gaps

- No primary factor-return series were pulled (Ken French library, AQR data sets, MSCI factor index returns) and no figures for the second half of 2026 were found; all numbers are from provider commentaries with differing definitions and, for 2026, internal inconsistencies.
- Year-by-year factor returns for 2020-2024 (the 2020 value crash, the 2022 value/low-vol outperformance, the 2023-2024 mega-cap growth and momentum leadership) are not sourced here in numbers.
- No specific 2020-2026 return series for a shareholder-yield or net-payout-yield factor outside the US, and none for EM dividend indices, was found.
