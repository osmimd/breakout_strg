# NAS100 Manual Backtest

A mobile-friendly journal for manually testing the NAS100 M5 New York breakout strategy.

1. Replay historical NAS100 candles on an external chart.
2. Choose the historical New York session date and enter the 09:55–10:00 candle high/low.
3. Record the setup, direction, levels reached, and first exit for each target/management approach.
4. Review win rate, net R, expectancy, profit factor, drawdown, and strategy comparisons.
5. Export backtest CSVs or full JSON backups regularly. Data is saved in this browser's local storage.

The app does not import market candles, replay charts, or place orders. Existing strategy timing and calculations are unchanged. New journals start empty with the baseline selected; comparisons remain available for research.

Live-session controls and prop-challenge tracking have been removed. Existing live/sample records remain in full backups, but are excluded from backtest results and CSV exports. Legacy samples can be removed in Settings. Historical trade settings and first-exit records remain preserved.

## Development

```sh
bun install --frozen-lockfile
bun run dev
bun run lint
bun run test
bun run build
```

No API key or backend is required.
