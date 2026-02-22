/**
 * FitTrack Pro - Main Application Logic
 * Handles data persistence, UI updates, and feature calculations
 */

// --- STATE MANAGEMENT ---

// Default state if no data in localStorage
const defaultState = {
    profile: {
        name: 'Athlete',
        height: 175,
        targetWeight: 75,
        calorieTarget: 2000,
        configured: false
    },
    theme: 'dark',
    workouts: [],
    measurements: [],
    foodLog: []
};

// Application State
let appState = {
    profile: {},
    theme: 'dark',
    workouts: [],
    measurements: [],
    foodLog: []
};

// Chart Instance
let weightChartInstance = null;

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    initTheme();
    setupEventListeners();
    updateUI();
});

// Load data from localStorage
function loadData() {
    const savedData = localStorage.getItem('fitTrackData');
    if (savedData) {
        appState = JSON.parse(savedData);

        // Ensure arrays exist if migrating from older versions
        if (!appState.workouts) appState.workouts = [];
        if (!appState.measurements) appState.measurements = [];
        if (!appState.foodLog) appState.foodLog = [];
        if (!appState.profile.calorieTarget) appState.profile.calorieTarget = 2000;
    } else {
        appState = JSON.parse(JSON.stringify(defaultState));
        saveData();
    }
}

// Save data to localStorage
function saveData() {
    localStorage.setItem('fitTrackData', JSON.stringify(appState));
}

// --- EVENT LISTENERS ---
function setupEventListeners() {
    // Navigation
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.section');
    const redirectBtns = document.querySelectorAll('.nav-redirect');

    function navigateToSection(targetId) {
        // Update Active Nav Item
        navItems.forEach(nav => {
            if (nav.dataset.target === targetId) {
                nav.classList.add('active');
            } else {
                nav.classList.remove('active');
            }
        });

        // Show Target Section
        sections.forEach(sec => {
            if (sec.id === targetId) {
                sec.classList.add('active');
                sec.style.animation = 'none';
                sec.offsetHeight; // trigger reflow
                sec.style.animation = null;

                // Redraw chart if navigating to chart section
                if (targetId === 'progress-chart') {
                    renderChart();
                }
            } else {
                sec.classList.remove('active');
            }
        });
    }

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navigateToSection(item.dataset.target);
        });
    });

    redirectBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            navigateToSection(btn.dataset.target);
        });
    });

    // Theme Toggle
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

    // Profile Modal
    const profileModal = document.getElementById('profile-modal');
    document.getElementById('edit-profile-btn').addEventListener('click', () => {
        document.getElementById('profile-name').value = appState.profile.name !== 'Athlete' ? appState.profile.name : '';
        document.getElementById('profile-height').value = appState.profile.height || '';
        document.getElementById('profile-target-weight').value = appState.profile.targetWeight || '';
        profileModal.classList.add('active');
    });

    document.querySelectorAll('.close-modal, .modal-backdrop').forEach(el => {
        el.addEventListener('click', () => {
            profileModal.classList.remove('active');
        });
    });

    document.getElementById('profile-form').addEventListener('submit', (e) => {
        e.preventDefault();
        appState.profile = {
            name: document.getElementById('profile-name').value || 'Athlete',
            height: parseFloat(document.getElementById('profile-height').value),
            targetWeight: parseFloat(document.getElementById('profile-target-weight').value),
            configured: true
        };
        saveData();
        updateDashboardCards();
        profileModal.classList.remove('active');
        showToast('Profile updated successfully', 'success');
    });

    // Workout Logger
    document.getElementById('workout-form').addEventListener('submit', handleWorkoutSubmit);
    document.getElementById('workout-cancel').addEventListener('click', resetWorkoutForm);
    document.getElementById('clear-workouts').addEventListener('click', () => {
        if (confirm('Are you sure you want to clear all workout history?')) {
            appState.workouts = [];
            saveData();
            renderWorkouts();
            updateDashboardCards();
            showToast('Workout history cleared', 'success');
        }
    });

    // Body Progress
    document.getElementById('progress-date').valueAsDate = new Date(); // Set today's date
    document.getElementById('progress-form').addEventListener('submit', handleProgressSubmit);
    document.getElementById('clear-progress').addEventListener('click', () => {
        if (confirm('Are you sure you want to clear all measurement history?')) {
            appState.measurements = [];
            saveData();
            renderMeasurements();
            updateDashboardCards();
            showToast('Measurement history cleared', 'success');
        }
    });

    // Calorie Calc
    document.getElementById('calorie-form').addEventListener('submit', handleCalorieSubmit);

    // Calorie Tracker
    document.getElementById('food-date').valueAsDate = new Date();
    document.getElementById('log-view-date').valueAsDate = new Date();
    document.getElementById('food-form').addEventListener('submit', handleFoodSubmit);
    document.getElementById('food-cancel').addEventListener('click', resetFoodForm);
    document.getElementById('log-view-date').addEventListener('change', renderFoodLog);
}

// --- UI UPDATES ---
function updateUI() {
    updateDashboardCards();
    renderWorkouts();
    renderMeasurements();
    renderFoodLog();
}

// --- THEME ---
function initTheme() {
    const htmlEl = document.documentElement;
    htmlEl.setAttribute('data-theme', appState.theme);
}

function toggleTheme() {
    const htmlEl = document.documentElement;
    appState.theme = appState.theme === 'dark' ? 'light' : 'dark';
    htmlEl.setAttribute('data-theme', appState.theme);
    saveData();

    // Update chart colors if chart exists
    if (weightChartInstance) {
        renderChart();
    }
}

// --- DASHBOARD FEATURE ---
function updateDashboardCards() {
    // 1. Profile Data
    document.getElementById('dash-username').textContent = appState.profile.name || 'Athlete';
    document.getElementById('dash-target-weight').textContent = appState.profile.targetWeight ? appState.profile.targetWeight.toFixed(1) : '--';

    // 2. Current Weight (from latest measurement or placeholder)
    let currentWeight = 0;
    if (appState.measurements.length > 0) {
        // Sort to get the latest
        const sorted = [...appState.measurements].sort((a, b) => new Date(b.date) - new Date(a.date));
        currentWeight = sorted[0].weight;
        document.getElementById('dash-current-weight').textContent = currentWeight.toFixed(1);
    } else {
        document.getElementById('dash-current-weight').textContent = '--';
    }

    // 3. BMI Calculation
    const bmiEl = document.getElementById('dash-bmi');
    const bmiStatusEl = document.getElementById('dash-bmi-status');

    if (currentWeight > 0 && appState.profile.height > 0) {
        const heightInMeters = appState.profile.height / 100;
        const bmi = currentWeight / (heightInMeters * heightInMeters);

        bmiEl.textContent = bmi.toFixed(1);

        // BMI Categories
        bmiStatusEl.className = 'status-badge';
        if (bmi < 18.5) {
            bmiStatusEl.textContent = 'Underweight';
            bmiStatusEl.classList.add('status-underweight');
        } else if (bmi >= 18.5 && bmi < 25) {
            bmiStatusEl.textContent = 'Normal';
            bmiStatusEl.classList.add('status-normal');
        } else if (bmi >= 25 && bmi < 30) {
            bmiStatusEl.textContent = 'Overweight';
            bmiStatusEl.classList.add('status-overweight');
        } else {
            bmiStatusEl.textContent = 'Obese';
            bmiStatusEl.classList.add('status-obese');
        }
    } else {
        bmiEl.textContent = '--';
        bmiStatusEl.textContent = appState.profile.configured ? 'Log a weight' : 'Enter profile data';
        bmiStatusEl.className = 'status-badge';
    }

    // 4. Weekly Workouts
    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const workoutsThisWeek = appState.workouts.filter(w => {
        const workoutDate = new Date(w.date);
        return workoutDate >= oneWeekAgo;
    });

    document.getElementById('dash-weekly-workouts').textContent = workoutsThisWeek.length;

    // 5. Daily Calories Widget
    const todayStr = new Date().toISOString().split('T')[0];
    const todaysFood = appState.foodLog.filter(f => f.date === todayStr);
    const consumed = todaysFood.reduce((sum, item) => sum + item.calories, 0);
    const target = appState.profile.calorieTarget || 2000;

    document.getElementById('dash-cal-consumed').textContent = consumed.toLocaleString();
    document.getElementById('dash-cal-target').textContent = target.toLocaleString();

    const remaining = target - consumed;
    document.getElementById('dash-cal-remaining').textContent = remaining > 0 ? remaining.toLocaleString() : '0';

    const progressPercent = Math.min((consumed / target) * 100, 100);
    const progressBar = document.getElementById('dash-cal-progress');
    progressBar.style.width = `${progressPercent}%`;

    if (consumed > target) {
        progressBar.classList.add('over-limit');
    } else {
        progressBar.classList.remove('over-limit');
    }
}

// --- WORKOUT LOGGER FEATURE ---
function handleWorkoutSubmit(e) {
    e.preventDefault();

    const idInput = document.getElementById('workout-id').value;
    const name = document.getElementById('exercise-name').value;
    const sets = parseInt(document.getElementById('workout-sets').value);
    const reps = parseInt(document.getElementById('workout-reps').value);
    const weight = parseFloat(document.getElementById('workout-weight').value);
    const volume = sets * reps * weight;

    const workoutObj = {
        name,
        sets,
        reps,
        weight,
        volume,
        date: new Date().toISOString()
    };

    if (idInput) {
        // Edit existing
        const index = appState.workouts.findIndex(w => w.id === idInput);
        if (index !== -1) {
            workoutObj.id = idInput;
            workoutObj.date = appState.workouts[index].date; // preserve original date
            appState.workouts[index] = workoutObj;
            showToast('Workout updated', 'success');
        }
    } else {
        // Add new
        workoutObj.id = 'wo_' + Date.now();
        appState.workouts.push(workoutObj);
        showToast('Workout logged', 'success');
    }

    saveData();
    resetWorkoutForm();
    renderWorkouts();
    updateDashboardCards();
}

function resetWorkoutForm() {
    document.getElementById('workout-form').reset();
    document.getElementById('workout-id').value = '';
    document.getElementById('workout-cancel').classList.add('hidden');
    document.getElementById('workout-submit').innerHTML = '<i class="fa-solid fa-check"></i> Save Workout';
}

function editWorkout(id) {
    const workout = appState.workouts.find(w => w.id === id);
    if (workout) {
        document.getElementById('workout-id').value = workout.id;
        document.getElementById('exercise-name').value = workout.name;
        document.getElementById('workout-sets').value = workout.sets;
        document.getElementById('workout-reps').value = workout.reps;
        document.getElementById('workout-weight').value = workout.weight;

        document.getElementById('workout-cancel').classList.remove('hidden');
        document.getElementById('workout-submit').innerHTML = '<i class="fa-solid fa-save"></i> Update Workout';

        // Focus form
        document.getElementById('exercise-name').focus();
    }
}

function deleteWorkout(id) {
    if (confirm('Delete this workout?')) {
        appState.workouts = appState.workouts.filter(w => w.id !== id);
        saveData();
        renderWorkouts();
        updateDashboardCards();
        showToast('Workout deleted', 'success');
    }
}

function renderWorkouts() {
    const tbody = document.getElementById('workout-tbody');
    const emptyState = document.getElementById('workout-empty-state');
    const tableContainer = document.querySelector('#workout-logger .table-responsive');

    tbody.innerHTML = '';

    if (appState.workouts.length === 0) {
        emptyState.classList.remove('hidden');
        tableContainer.style.display = 'none';
        return;
    }

    emptyState.classList.add('hidden');
    tableContainer.style.display = 'block';

    // Sort logic (newest first)
    const sorted = [...appState.workouts].sort((a, b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(workout => {
        const dateStr = new Date(workout.date).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric'
        });

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${dateStr}</td>
            <td><strong>${workout.name}</strong></td>
            <td>${workout.sets} × ${workout.reps} × ${workout.weight}kg</td>
            <td><strong>${workout.volume.toLocaleString()}</strong> <small>kg</small></td>
            <td>
                <div style="display: flex; gap: 8px;">
                    <button class="action-btn edit-btn" onclick="editWorkout('${workout.id}')" title="Edit">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="action-btn delete-btn" onclick="deleteWorkout('${workout.id}')" title="Delete">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Global scope for onclick handlers
window.editWorkout = editWorkout;
window.deleteWorkout = deleteWorkout;

// --- BODY PROGRESS FEATURE ---
function handleProgressSubmit(e) {
    e.preventDefault();

    const dateStr = document.getElementById('progress-date').value;
    const weight = parseFloat(document.getElementById('progress-weight').value);
    const chest = parseFloat(document.getElementById('progress-chest').value);
    const waist = parseFloat(document.getElementById('progress-waist').value);
    const arms = parseFloat(document.getElementById('progress-arms').value);

    // Check if measurement for this date already exists
    const existingIndex = appState.measurements.findIndex(m => m.date === dateStr);

    const measurementObj = {
        id: existingIndex !== -1 ? appState.measurements[existingIndex].id : 'meas_' + Date.now(),
        date: dateStr,
        weight,
        chest,
        waist,
        arms
    };

    if (existingIndex !== -1) {
        appState.measurements[existingIndex] = measurementObj;
        showToast('Measurement updated', 'success');
    } else {
        appState.measurements.push(measurementObj);
        showToast('Measurement logged', 'success');
    }

    saveData();
    document.getElementById('progress-form').reset();
    document.getElementById('progress-date').valueAsDate = new Date();

    renderMeasurements();
    updateDashboardCards();

    // Refresh chart if it has been rendered
    if (weightChartInstance) renderChart();
}

function deleteMeasurement(id) {
    if (confirm('Delete this measurement?')) {
        appState.measurements = appState.measurements.filter(m => m.id !== id);
        saveData();
        renderMeasurements();
        updateDashboardCards();
        if (weightChartInstance) renderChart();
        showToast('Measurement deleted', 'success');
    }
}
window.deleteMeasurement = deleteMeasurement;

function renderMeasurements() {
    const tbody = document.getElementById('progress-tbody');
    const emptyState = document.getElementById('progress-empty-state');
    const tableContainer = document.querySelector('#body-progress .table-responsive');

    tbody.innerHTML = '';

    if (appState.measurements.length === 0) {
        emptyState.classList.remove('hidden');
        tableContainer.style.display = 'none';
        return;
    }

    emptyState.classList.add('hidden');
    tableContainer.style.display = 'block';

    // Sort oldest to newest to calculate differences
    const sorted = [...appState.measurements].sort((a, b) => new Date(a.date) - new Date(b.date));

    // Reverse for display (newest first)
    const reversed = [...sorted].reverse();

    reversed.forEach((meas, idx) => {
        // Calculate diff with previous entry (which is idx+1 in reversed array)
        let diffHtml = '';
        if (idx < reversed.length - 1) {
            const prev = reversed[idx + 1];
            const diff = meas.weight - prev.weight;
            if (diff !== 0) {
                const diffClass = diff > 0 ? 'toast-error' : 'toast-success'; // Using existing colors temporarily
                const diffColor = diff > 0 ? 'var(--danger)' : 'var(--success)';
                const diffIcon = diff > 0 ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down';
                const sign = diff > 0 ? '+' : '';
                diffHtml = `<span style="color: ${diffColor}; font-size: 0.8rem; margin-left: 6px;"><i class="fa-solid ${diffIcon}"></i> ${sign}${diff.toFixed(1)}</span>`;
            }
        }

        const dateStr = new Date(meas.date).toLocaleDateString(undefined, {
            month: 'short', day: 'numeric', year: 'numeric'
        });

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${dateStr}</td>
            <td><strong>${meas.weight.toFixed(1)}</strong>${diffHtml}</td>
            <td>${meas.chest.toFixed(1)}</td>
            <td>${meas.waist.toFixed(1)}</td>
            <td>${meas.arms.toFixed(1)}</td>
            <td>
                <button class="action-btn delete-btn" onclick="deleteMeasurement('${meas.id}')" title="Delete">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// --- CALORIE CALCULATOR ---
function handleCalorieSubmit(e) {
    e.preventDefault();

    const age = parseInt(document.getElementById('cal-age').value);
    const gender = document.getElementById('cal-gender').value;
    const weight = parseFloat(document.getElementById('cal-weight').value);
    const height = parseFloat(document.getElementById('cal-height').value);
    const activityLevel = parseFloat(document.getElementById('cal-activity').value);

    // Mifflin-St Jeor Equation
    // Men = (10 × weight in kg) + (6.25 × height in cm) - (5 × age in years) + 5
    // Women = (10 × weight in kg) + (6.25 × height in cm) - (5 × age in years) - 161

    let bmr = (10 * weight) + (6.25 * height) - (5 * age);

    if (gender === 'male') {
        bmr += 5;
    } else {
        bmr -= 161;
    }

    const maintenance = Math.round(bmr * activityLevel);
    const fatLoss = maintenance - 500;
    const muscleGain = maintenance + 300;

    // Update UI
    document.getElementById('res-bmr').textContent = Math.round(bmr).toLocaleString();
    document.getElementById('res-maintenance').textContent = maintenance.toLocaleString();
    document.getElementById('res-fatloss').textContent = fatLoss.toLocaleString();
    document.getElementById('res-musclegain').textContent = muscleGain.toLocaleString();

    // Show results
    document.getElementById('cal-empty-state').classList.add('hidden');
    document.getElementById('cal-results').classList.remove('hidden');

    // Pre-fill profile with these specs if not set
    if (!appState.profile.configured) {
        document.getElementById('profile-height').value = height;
        appState.profile.height = height;
        // save silently
        saveData();
    }
}

function setCalorieTarget(type) {
    const valueEl = document.getElementById(`res-${type.replace('-', '')}`);
    if (valueEl) {
        const target = parseInt(valueEl.textContent.replace(/,/g, ''));
        if (!isNaN(target) && target > 0) {
            appState.profile.calorieTarget = target;
            saveData();
            updateDashboardCards();
            showToast(`Goal set to ${target.toLocaleString()} kcal`, 'success');
        }
    }
}
window.setCalorieTarget = setCalorieTarget;

// --- DAILY CALORIE TRACKER ---
function handleFoodSubmit(e) {
    e.preventDefault();

    const idInput = document.getElementById('food-id').value;
    const name = document.getElementById('food-name').value;
    const calories = parseInt(document.getElementById('food-calories').value);
    const dateStr = document.getElementById('food-date').value;

    const foodObj = {
        name,
        calories,
        date: dateStr
    };

    if (idInput) {
        const index = appState.foodLog.findIndex(f => f.id === idInput);
        if (index !== -1) {
            foodObj.id = idInput;
            appState.foodLog[index] = foodObj;
            showToast('Food log updated', 'success');
        }
    } else {
        foodObj.id = 'food_' + Date.now();
        appState.foodLog.push(foodObj);
        showToast('Food logged', 'success');
    }

    saveData();
    resetFoodForm();

    // Automatically switch view date to the one just logged
    document.getElementById('log-view-date').value = dateStr;
    renderFoodLog();
    updateDashboardCards();
}

function resetFoodForm() {
    const currentViewDate = document.getElementById('log-view-date').value || new Date().toISOString().split('T')[0];
    document.getElementById('food-form').reset();
    document.getElementById('food-id').value = '';
    document.getElementById('food-date').value = currentViewDate;
    document.getElementById('food-cancel').classList.add('hidden');
    document.getElementById('food-submit').innerHTML = '<i class="fa-solid fa-plus"></i> Add Entry';
}

function editFood(id) {
    const food = appState.foodLog.find(f => f.id === id);
    if (food) {
        document.getElementById('food-id').value = food.id;
        document.getElementById('food-name').value = food.name;
        document.getElementById('food-calories').value = food.calories;
        document.getElementById('food-date').value = food.date;

        document.getElementById('food-cancel').classList.remove('hidden');
        document.getElementById('food-submit').innerHTML = '<i class="fa-solid fa-save"></i> Update Entry';

        // Focus form
        document.getElementById('food-name').focus();
    }
}

function deleteFood(id) {
    if (confirm('Delete this food entry?')) {
        appState.foodLog = appState.foodLog.filter(f => f.id !== id);
        saveData();
        renderFoodLog();
        updateDashboardCards();
        showToast('Entry deleted', 'success');
    }
}
window.editFood = editFood;
window.deleteFood = deleteFood;

function renderFoodLog() {
    const tbody = document.getElementById('food-tbody');
    const emptyState = document.getElementById('food-empty-state');
    const tableContainer = document.querySelector('#calorie-tracker .table-responsive');
    const totalEl = document.getElementById('food-total-cals');

    const viewDateStr = document.getElementById('log-view-date').value || new Date().toISOString().split('T')[0];

    // Set form date to match view date for convenience
    if (!document.getElementById('food-id').value) {
        document.getElementById('food-date').value = viewDateStr;
    }

    tbody.innerHTML = '';

    const todaysFood = appState.foodLog.filter(f => f.date === viewDateStr);

    if (todaysFood.length === 0) {
        emptyState.classList.remove('hidden');
        tableContainer.style.display = 'none';
        return;
    }

    emptyState.classList.add('hidden');
    tableContainer.style.display = 'block';

    let totalCalories = 0;

    todaysFood.forEach(food => {
        totalCalories += food.calories;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${food.name}</strong></td>
            <td>${food.calories.toLocaleString()} kcal</td>
            <td>
                <div style="display: flex; gap: 8px;">
                    <button class="action-btn edit-btn" onclick="editFood('${food.id}')" title="Edit">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="action-btn delete-btn" onclick="deleteFood('${food.id}')" title="Delete">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });

    totalEl.textContent = `${totalCalories.toLocaleString()} kcal`;

    // Highlight over target
    const target = appState.profile.calorieTarget || 2000;
    if (totalCalories > target) {
        totalEl.style.color = 'var(--danger)';
    } else {
        totalEl.style.color = 'inherit';
    }
}

// --- PROGRESS CHART ---
function renderChart() {
    const canvas = document.getElementById('weightChart');
    const emptyState = document.getElementById('chart-empty-state');

    if (appState.measurements.length === 0) {
        canvas.style.display = 'none';
        emptyState.classList.remove('hidden');
        return;
    }

    canvas.style.display = 'block';
    emptyState.classList.add('hidden');

    // Sort oldest to newest
    const sorted = [...appState.measurements].sort((a, b) => new Date(a.date) - new Date(b.date));

    const labels = sorted.map(m => new Date(m.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
    const data = sorted.map(m => m.weight);

    // Theme colors
    const isDark = appState.theme === 'dark';
    const textColor = isDark ? '#f8fafc' : '#0f172a';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)';
    const primaryColor = '#3b82f6';

    if (weightChartInstance) {
        weightChartInstance.destroy();
    }

    const ctx = canvas.getContext('2d');

    // Create gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(59, 130, 246, 0.5)');
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0.0)');

    weightChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Weight (kg)',
                data: data,
                borderColor: primaryColor,
                backgroundColor: gradient,
                borderWidth: 3,
                pointBackgroundColor: isDark ? '#0f172a' : '#ffffff',
                pointBorderColor: primaryColor,
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.9)' : 'rgba(255, 255, 255, 0.9)',
                    titleColor: textColor,
                    bodyColor: textColor,
                    borderColor: gridColor,
                    borderWidth: 1,
                    padding: 12,
                    boxPadding: 6,
                    usePointStyle: true,
                    callbacks: {
                        label: function (context) {
                            return ` ${context.parsed.y} kg`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false,
                        drawBorder: false
                    },
                    ticks: {
                        color: isDark ? '#94a3b8' : '#64748b',
                        font: { family: 'Inter' }
                    }
                },
                y: {
                    grid: {
                        color: gridColor,
                        drawBorder: false
                    },
                    ticks: {
                        color: isDark ? '#94a3b8' : '#64748b',
                        font: { family: 'Inter' },
                        padding: 10
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index',
            },
        }
    });
}

// --- UTILITIES ---
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icon = type === 'success' ? 'fa-check-circle' : 'fa-circle-exclamation';

    toast.innerHTML = `
        <i class="fa-solid ${icon}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 10);

    // Remove after 3 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}
