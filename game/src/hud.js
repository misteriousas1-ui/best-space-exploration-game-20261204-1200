// Starfall Survey — the DOM interface over the canvas: the top bar
// with its gauges, the discovery log, the toasts, and the three
// panels (title, pause, end). The log is only rewritten when its
// content actually changed, so the panel never flickers.

function $(id) {
  return document.getElementById(id);
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function createHud() {
  const els = {
    fuelBar: $('fuel-bar'),
    fuelText: $('fuel-text'),
    hullBar: $('hull-bar'),
    hullText: $('hull-text'),
    timeText: $('time-text'),
    surveyText: $('survey-text'),
    creditsText: $('credits-text'),
    targetText: $('target-text'),
    logList: $('log-list'),
    toast: $('toast'),
    status: $('status'),
    titlePanel: $('title-panel'),
    pausePanel: $('pause-panel'),
    endPanel: $('end-panel'),
    endTitle: $('end-title'),
    endSub: $('end-sub'),
    endStats: $('end-stats'),
    endReplay: $('end-replay'),
  };
  let lastLogKey = '';
  let toastTimer = 0;

  function setBar(bar, text, value, low) {
    const pct = Math.max(0, Math.min(100, Math.round(value)));
    bar.style.width = `${pct}%`;
    bar.classList.toggle('low', !!low);
    text.textContent = `${pct}%`;
  }

  function targetLine(state) {
    if (state.docked) return `DOCKED — ${state.docked.name.toUpperCase()}`;
    if (state.scan.target) {
      const kind = state.scan.target.kind === 'planet' ? 'SURVEYING' : 'CHARTING';
      return `${kind} ${state.scan.target.ref.name.toUpperCase()} ${Math.floor(state.scan.progress * 100)}%`;
    }
    if (state.nav) return 'NAV — AUTOPILOT ENGAGED';
    if (state.flare.active) return 'SOLAR FLARE — SCANS SLOWED';
    return 'NO TARGET — CLICK THE MAP TO SET A COURSE';
  }

  return {
    update(state) {
      setBar(els.fuelBar, els.fuelText, state.fuel, state.fuel < 30);
      setBar(els.hullBar, els.hullText, state.hull, state.hull < 30);
      els.timeText.textContent = fmtClock(state.clock);
      els.timeText.classList.toggle('low', state.clock < 60);
      els.surveyText.textContent = `${state.surveyedCount}/7`;
      els.creditsText.textContent = `${state.credits} cr`;
      els.targetText.textContent = targetLine(state);

      const key = state.log.map((e) => `${e.kind}:${e.text}`).join('\n');
      if (key !== lastLogKey) {
        lastLogKey = key;
        els.logList.innerHTML = '';
        for (const entry of state.log.slice(-6)) {
          const li = document.createElement('li');
          li.className = `log-${entry.kind}`;
          li.textContent = entry.text;
          els.logList.appendChild(li);
        }
      }

      els.status.textContent = `Fuel ${Math.round(state.fuel)} percent. Hull ${Math.round(state.hull)} percent. `
        + `Time ${fmtClock(state.clock)}. Survey ${state.surveyedCount} of 7 worlds. `
        + `${state.credits} credits. ${state.beaconFound ? 'Beacon found.' : 'Beacon missing.'}`;
    },

    showPanel(name) {
      els.titlePanel.classList.toggle('hidden', name !== 'title');
      els.pausePanel.classList.toggle('hidden', name !== 'pause');
      els.endPanel.classList.toggle('hidden', name !== 'end');
    },

    toast(text, seconds) {
      els.toast.textContent = text;
      els.toast.classList.remove('hidden');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => els.toast.classList.add('hidden'), (seconds || 3) * 1000);
    },

    showEnd(state) {
      const won = state.status === 'won';
      els.endTitle.textContent = won ? 'SURVEY COMPLETE' : 'MISSION LOST';
      els.endTitle.classList.toggle('win', won);
      els.endTitle.classList.toggle('lose', !won);
      els.endSub.textContent = won
        ? 'All seven worlds charted and the lost beacon found. The Vireo Reach is mapped.'
        : state.loseReason === 'fuel'
          ? 'Out of fuel — the Kestrel drifts dark between the worlds.'
          : state.loseReason === 'hull'
            ? 'Hull breach — the Kestrel is lost.'
            : 'Mission window closed — the Kestrel never made it home in time.';
      const mins = Math.floor(state.elapsed / 60);
      const secs = Math.floor(state.elapsed % 60);
      const rows = [
        ['Worlds surveyed', `${state.surveyedCount} / 7`],
        ['Anomalies charted', `${state.anomalyCount} / 3`],
        ['Beacon', state.beaconFound ? 'FOUND' : 'MISSING'],
        ['Time used', `${mins}:${String(secs).padStart(2, '0')}`],
        ['Fuel left', `${Math.round(state.fuel)}%`],
        ['Hull', `${Math.round(state.hull)}%`],
        ['Credits', `${state.credits} cr`],
      ];
      if (won) rows.push(['Time bonus', `+${state.winBonus} cr`]);
      els.endStats.innerHTML = '';
      for (const [label, value] of rows) {
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.textContent = value;
        els.endStats.appendChild(dt);
        els.endStats.appendChild(dd);
      }
      this.showPanel('end');
      els.endReplay.focus();
    },
  };
}
