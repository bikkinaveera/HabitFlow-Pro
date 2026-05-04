// --- STATE MANAGEMENT ---
let currentMonday = getMonday(new Date());
let habits = [];
let myChart = null;

// Drag & drop state
let dragStartIndex = null;

const daysShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// --- DATE UTILITIES ---
function getMonday(d) {
  d = new Date(d);
  let day = d.getDay();
  let diff = d.getDate() - day + (day === 0 ? -6 : 1);
  let monday = new Date(d.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function updateDateHeader() {
  const options = { month: 'short', day: 'numeric' };
  const sunday = new Date(currentMonday);
  sunday.setDate(sunday.getDate() + 6);

  document.getElementById('current-week-range').innerText =
    `${currentMonday.toLocaleDateString('en-US', options)} - ${sunday.toLocaleDateString('en-US', { ...options, year: 'numeric' })}`;
}

// --- DATA PERSISTENCE ---
function loadWeekData() {
  const weekKey = `habits_${currentMonday.toISOString().split('T')[0]}`;
  const saved = localStorage.getItem(weekKey);

  if (saved) {
    habits = JSON.parse(saved);
  } else {
    const masterList = JSON.parse(localStorage.getItem('master_habit_names')) || [];
    habits = masterList.map(name => ({ name: name, days: new Array(7).fill(false) }));
  }
  render();
}

function saveData() {
  const weekKey = `habits_${currentMonday.toISOString().split('T')[0]}`;
  localStorage.setItem(weekKey, JSON.stringify(habits));

  const names = habits.map(h => h.name);
  localStorage.setItem('master_habit_names', JSON.stringify(names));
}

// --- STREAK LOGIC ---
function calculateStreak(daysArray) {
  let streak = 0;
  const today = new Date();
  const isCurrentWeek = getMonday(today).getTime() === currentMonday.getTime();
  let checkIndex = isCurrentWeek ? (today.getDay() + 6) % 7 : 6;

  for (let i = checkIndex; i >= 0; i--) {
    if (daysArray[i]) streak++;
    else break;
  }
  return streak;
}

// --- % COLOR CLASS HELPERS ---
// < 50 => red, 50-74 => yellow, >=75 => green
function pctClass(pct) {
  if (pct < 50) return 'pct-red';
  if (pct < 75) return 'pct-yellow';
  return 'pct-green';
}

// --- VISUALS (THICK BAR CHART) ---
function updateChart(dailyData) {
  const ctx = document.getElementById('habitChart').getContext('2d');
  if (myChart) myChart.destroy();

  myChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: daysShort,
      datasets: [{
        label: 'Completion %',
        data: dailyData,
        backgroundColor: 'rgba(99, 102, 241, 0.8)',
        borderColor: '#000000',
        borderWidth: 1,
        borderRadius: 10,
        barPercentage: 0.9,
        categoryPercentage: 0.9
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ctx.parsed.y + '%'
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 100,
          ticks: { callback: (value) => value + '%' },
          grid: { color: '#2e3244' }
        },
        x: { grid: { display: false } }
      }
    }
  });
}

// --- HABIT NAME EDIT (DOUBLE CLICK) ---
function startEditHabitName(hIdx, cellEl) {
  // prevent multiple editors
  if (cellEl.querySelector('input')) return;

  const currentName = habits[hIdx].name;

  const input = document.createElement('input');
  input.type = 'text';
  input.value = currentName;
  input.className = 'habit-edit-input';
  input.autocomplete = 'off';
  input.spellcheck = false;

  // Replace cell content with input
  cellEl.innerHTML = '';
  cellEl.appendChild(input);

  // focus + select
  input.focus();
  input.select();

  const finish = (save) => {
    const newName = input.value.trim();

    if (save) {
      // if empty, keep old name
      habits[hIdx].name = newName ? newName : currentName;
    }

    render(); // re-render + saveData()
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });

  // click outside => save
  input.addEventListener('blur', () => finish(true));
}

// --- CORE RENDER ---
function render() {
  const tbody = document.getElementById('habit-body');
  const statsGrid = document.getElementById('stats-grid');
  const weeklyAvgEl = document.getElementById('weekly-avg');
  const weeklyCard = document.querySelector('.weekly-avg-card');

  tbody.innerHTML = '';
  statsGrid.innerHTML = '';

  let dailyCompletionCounts = new Array(7).fill(0);

  habits.forEach((habit, hIdx) => {
    const tr = document.createElement('tr');
    const streak = calculateStreak(habit.days);

    // ✅ Drag & drop setup
    tr.draggable = true;
    tr.dataset.index = hIdx;

    tr.addEventListener('dragstart', (e) => {
      dragStartIndex = Number(tr.dataset.index);
      tr.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    tr.addEventListener('dragend', () => {
      tr.classList.remove('dragging');
      dragStartIndex = null;
      document.querySelectorAll('tr.drag-over').forEach(r => r.classList.remove('drag-over'));
    });

    tr.addEventListener('dragover', (e) => {
      e.preventDefault();
      tr.classList.add('drag-over');
      e.dataTransfer.dropEffect = 'move';
    });

    tr.addEventListener('dragleave', () => {
      tr.classList.remove('drag-over');
    });

    tr.addEventListener('drop', (e) => {
      e.preventDefault();
      tr.classList.remove('drag-over');

      const dropIndex = Number(tr.dataset.index);
      if (dragStartIndex === null || dropIndex === dragStartIndex) return;

      const moved = habits.splice(dragStartIndex, 1)[0];
      habits.splice(dropIndex, 0, moved);

      render();
    });

    // Build row HTML
    let rowHtml = `
  <td class="habit-name-cell" data-habit-index="${hIdx}">
    <span class="habit-name-text">${habit.name}</span>
    <span class="edit-icon">✎</span>
  </td>
`;

    habit.days.forEach((checked, dIdx) => {
      if (checked) dailyCompletionCounts[dIdx]++;

      rowHtml += `
        <td>
          <div class="checkbox-custom ${checked ? 'checked' : ''}"
               onclick="toggleDay(${hIdx}, ${dIdx})">
            ${checked ? `
              <svg class="check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
                xmlns="http://www.w3.org/2000/svg">
                <path d="M5 10.5712L10.2222 18L20 6"
                      stroke="white"
                      stroke-width="3"
                      stroke-linecap="round"
                      stroke-linejoin="round"/>
              </svg>
            ` : ''}
          </div>
        </td>
      `;
    });

    tr.innerHTML =
      rowHtml +
      `<td class="streak-cell">${streak > 0 ? `${streak}d🔥` : `${streak}d`}</td>
       <td><button class="btn-del" onclick="deleteHabit(${hIdx})">🗑️</button></td>`;

    tbody.appendChild(tr);

    // ✅ Attach edit handler to habit name cell (double click)
    const nameCell = tr.querySelector('.habit-name-cell');
    nameCell.addEventListener('dblclick', (e) => {
      // stop row dragging while editing
      e.stopPropagation();
      startEditHabitName(hIdx, nameCell);
    });
  });

  // Daily percentages
  const dailyPcts = dailyCompletionCounts.map(count =>
    habits.length ? Math.round((count / habits.length) * 100) : 0
  );

  // Daily completion boxes with dynamic color
  dailyPcts.forEach((pct, i) => {
    const cls = pctClass(pct);
    statsGrid.innerHTML += `
      <div class="stat-box ${cls}">
        <span>${daysShort[i]}</span>
        <strong>${pct}%</strong>
      </div>
    `;
  });

  // Weekly Average
  const totalDone = habits.reduce((acc, h) => acc + h.days.filter(d => d).length, 0);
  const totalPossible = habits.length * 7;
  const weeklyAvgPct = totalPossible ? Math.round((totalDone / totalPossible) * 100) : 0;

  weeklyAvgEl.innerText = weeklyAvgPct + '%';

  if (weeklyCard) {
    weeklyCard.classList.remove('pct-red', 'pct-yellow', 'pct-green');
    weeklyCard.classList.add(pctClass(weeklyAvgPct));
  }

  updateDateHeader();
  updateChart(dailyPcts);
  saveData();
}

// --- INTERACTION ---
function addHabit() {
  const input = document.getElementById('habit-input');
  if (!input.value.trim()) return;

  habits.push({ name: input.value.trim(), days: new Array(7).fill(false) });
  input.value = '';
  render();
}

window.toggleDay = (hIdx, dIdx) => {
  habits[hIdx].days[dIdx] = !habits[hIdx].days[dIdx];
  render();
};

window.deleteHabit = (idx) => {
  habits.splice(idx, 1);
  render();
};

// --- NAVIGATION ---
document.getElementById('prev-week').onclick = () => {
  currentMonday.setDate(currentMonday.getDate() - 7);
  loadWeekData();
};

document.getElementById('next-week').onclick = () => {
  currentMonday.setDate(currentMonday.getDate() + 7);
  loadWeekData();
};

const calTrigger = document.getElementById('date-display-trigger');
const calInput = document.getElementById('calendar-input');

calTrigger.onclick = () => calInput.showPicker();

calInput.onchange = (e) => {
  currentMonday = getMonday(new Date(e.target.value));
  loadWeekData();
};

document.getElementById('add-btn').onclick = addHabit;

const habitInput = document.getElementById('habit-input');

habitInput.addEventListener('keydown', function (e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    addHabit();
  }
});

// Initialize
loadWeekData();