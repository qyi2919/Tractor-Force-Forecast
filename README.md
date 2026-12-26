# FieldLab · Electric Tractor Draft Force Forecasting

**[Open Forecast](https://qyi2919.github.io/Tractor-Force-Forecast/)** · [Research](https://qyi2919.github.io/Tractor-Force-Forecast/#journey) · [Evaluation](https://qyi2919.github.io/Tractor-Force-Forecast/#results) · [Download sample CSV](https://qyi2919.github.io/Tractor-Force-Forecast/example.csv)

If a tractor needs 4,000 N to pull an implement now, how much force will it need one second from now? **Baseline A** predicts 4,000 N. **M1101** uses the last 100 draft force readings to forecast the same instant. FieldLab lets you replay both forecasts and see when each comes closer to the observed force.

[![FieldLab showing the forecast, replay timeline and error comparison](docs/homepage.png)](https://qyi2919.github.io/Tractor-Force-Forecast/)

## Explore a forecast

1. Choose **Varying load**, **Steady pull** or **Engagement and lift**. Each example pairs a 60-second synthetic signal with precomputed M1101 forecasts.
2. Drag the timeline in **Single forecast** to inspect one prediction. Switch to **Comparison** to follow successive forecasts over time. The dashed orange line shows Baseline A and the blue line shows M1101.
3. When the lines overlap, select **Adjustment**. A positive value means M1101 predicted a higher force than Baseline A. Check **Evaluation** to see whether the adjustment reduced the average error.
4. Use **Export CSV** to save forecasts, observations and absolute errors for the selected segment.

## Import your own data

Select **Import CSV** and choose a UTF-8 file up to 64 MiB. Use the header `time_s,force_N` for time in seconds and draft force in newtons. FieldLab also accepts a single column of force readings without a header, sampled at 20 Hz.

| Input | Available analysis |
| --- | --- |
| Built-in examples or the unchanged sample CSV | Replay, compare and score both methods |
| Your own CSV | Run Baseline A, replay measurements and score the forecasts |
| Your own CSV and a compatible private prediction package | Run M1101 locally and compare it with Baseline A |

The app starts a new segment when the sampling interval departs from 0.05 seconds, the segment ID changes or the shortest angular distance between successive headings exceeds 45°. You can select each segment separately. Segments with fewer than 100 readings are skipped.

## Read the results

- Each **forecast window** contains 100 consecutive readings from one segment. At 20 Hz, the first and last readings are 4.95 seconds apart. A window ending at 10.00 seconds predicts the force at 11.00 seconds.
- FieldLab can **score the first forecast** after 120 readings. It leaves the error cells blank for forecasts beyond the end of a segment, up to 20 per segment. M1101 columns also stay blank when only Baseline A runs.
- Lower **mean absolute error (MAE)** indicates closer forecasts. Subtracting M1101 MAE from Baseline A MAE gives the average error reduction in newtons. Adjacent windows overlap heavily and should not be counted as independent trials.

## Run locally

FieldLab uses HTML, CSS and plain JavaScript. From the repository root, start a local server with Python.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [FieldLab on localhost](http://127.0.0.1:8000/). Run `python3 tests/check.py` to verify static assets, sample windows and example scores. If you have the JavaScriptCore shell, run `jsc csv.js tests/csv.js` to test the CSV parser.

## Privacy and scope

The browser processes selected files locally. The app does not upload CSV files or prediction packages. It checks the private package against the supported version before use. Reloading the page clears the selection.

This public demo excludes field records, internal reports, training code, the M1101 inference implementation, model weights and the private prediction package. Example scores describe synthetic signals only. Do not use this demo to control equipment.
