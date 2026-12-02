const STORAGE_KEY = 'pawapuro_assessment_data_v2';
let currentTab = 'batter';

function init() {
    // 最初は変化球を1列だけ追加
    addPitchRow(null, false);
    loadSavedData();
    syncNumericInputs();
    generateOutput();
}

function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-btn').forEach((btn, idx) => {
        btn.classList.toggle('active', (idx === 0 && tab === 'batter') || (idx === 1 && tab === 'pitcher'));
    });
    document.getElementById('batterForm').classList.toggle('active', tab === 'batter');
    document.getElementById('pitcherForm').classList.toggle('active', tab === 'pitcher');
    saveData();
    generateOutput();
}

// 入力内容が純粋な数値のみなら自動的に type="number" にする
function syncNumericInputs() {
    const inputs = document.querySelectorAll('input[type="text"], input[type="number"]');
    inputs.forEach((el) => {
        if (el.dataset.lockText === 'true') return;
        const raw = el.value.trim();
        if (raw === '') return;
        if (/^[+-]?\d+(\.\d+)?$/.test(raw)) {
            if (el.type !== 'number') {
                el.type = 'number';
                el.step = 'any';
            }
        }
    });
}

// 変化球行を追加（最初は1列、ボタンで追加可能）
function addPitchRow(data = null, shouldUpdate = true) {
    const pitchList = document.getElementById('pitchList');
    const index = pitchList.children.length + 1;

    const row = document.createElement('div');
    row.className = 'pitch-row';
    row.innerHTML = `
    <div class="field">
      <label>球種名（#${index}）</label>
      <input type="text" class="pitch-name" data-lock-text="true" placeholder="フォーク" value="${escapeAttr(data?.name || '')}" />
    </div>
    <div class="field">
      <label>投球割合</label>
      <input type="number" step="any" class="pitch-usage" placeholder="20" value="${escapeAttr(data?.usage || '')}" />
    </div>
    <div class="field">
      <label>平均球速</label>
      <input type="number" step="any" class="pitch-speed" placeholder="141" value="${escapeAttr(data?.speed || '')}" />
    </div>
    <div class="field">
      <label>空振り率</label>
      <input type="number" step="any" class="pitch-whiff" placeholder="26" value="${escapeAttr(data?.whiff || '')}" />
    </div>
    <div class="field">
      <label>被打率</label>
      <input type="number" step="0.001" class="pitch-avg" placeholder="0.150" value="${escapeAttr(data?.avg || '')}" />
    </div>
    <div class="field">
      <button type="button" class="remove-pitch-btn" onclick="removePitchRow(this)">削除</button>
    </div>
  `;

    pitchList.appendChild(row);
    refreshPitchLabels();

    if (shouldUpdate) {
        saveData();
        generateOutput();
    }
}

function removePitchRow(btn) {
    const pitchList = document.getElementById('pitchList');
    const row = btn.closest('.pitch-row');
    if (!row) return;

    // 最低1列は残し、1列しかない場合は中身を空にする
    if (pitchList.children.length <= 1) {
        row.querySelectorAll('input').forEach((input) => {
            input.value = '';
        });
    } else {
        row.remove();
    }

    refreshPitchLabels();
    saveData();
    generateOutput();
}

function refreshPitchLabels() {
    const rows = document.querySelectorAll('#pitchList .pitch-row');
    rows.forEach((row, idx) => {
        const firstLabel = row.querySelector('.field label');
        if (firstLabel) {
            firstLabel.textContent = `球種名（#${idx + 1}）`;
        }
    });
}

// 数値の表示フォーマット（単位・打率表記・符号の自動付与）
function formatValue(el, rawVal) {
    const trimmed = rawVal.trim();
    if (trimmed === '') return '';

    const formatType = el.dataset.format || '';
    const unit = el.dataset.unit || '';
    const isNumeric = /^[+-]?\d+(\.\d+)?$/.test(trimmed);

    if (formatType === 'avg' && isNumeric) {
        const num = parseFloat(trimmed);
        // 1.000以上（OPSなど）はそのまま小数第3位、1未満は先頭0を省略して .302 のように表記
        if (num >= 1) {
            return num.toFixed(3);
        }
        const fixed = Math.abs(num).toFixed(3).replace(/^0/, '');
        return num < 0 ? `-${fixed}` : fixed;
    }

    if (formatType === 'signed' && isNumeric) {
        const num = parseFloat(trimmed);
        const sign = num > 0 ? '+' : '';
        return `${sign}${num}${unit}`;
    }

    if (unit && isNumeric) {
        return `${trimmed}${unit}`;
    }

    return trimmed;
}

function formatPitchRows() {
    const rows = document.querySelectorAll('#pitchList .pitch-row');
    const lines = [];

    rows.forEach((row, idx) => {
        const name = row.querySelector('.pitch-name')?.value.trim() || '';
        const usage = row.querySelector('.pitch-usage')?.value.trim() || '';
        const speed = row.querySelector('.pitch-speed')?.value.trim() || '';
        const whiff = row.querySelector('.pitch-whiff')?.value.trim() || '';
        const avg = row.querySelector('.pitch-avg')?.value.trim() || '';

        if (!name && !usage && !speed && !whiff && !avg) return;

        const parts = [];
        if (usage !== '') parts.push(`割合${usage}%`);
        if (speed !== '') parts.push(`${speed}km/h`);
        if (whiff !== '') parts.push(`空振り率${whiff}%`);
        if (avg !== '') {
            const avgInput = row.querySelector('.pitch-avg');
            avgInput.dataset.format = 'avg';
            parts.push(`被打率${formatValue(avgInput, avg)}`);
        }

        const label = name || `球種${idx + 1}`;
        lines.push(`  ・${label}：${parts.join('、')}`);
    });

    return lines;
}

function onFormInput() {
    syncNumericInputs();
    saveData();
    generateOutput();
}

function generateOutput() {
    const form = document.getElementById(currentTab === 'batter' ? 'batterForm' : 'pitcherForm');
    const title = currentTab === 'batter'
        ? '【パワプロ選手査定依頼：打者（野手）データ】'
        : '【パワプロ選手査定依頼：投手データ】';
    const lines = [title, ''];

    const cards = form.querySelectorAll('.card');
    cards.forEach((card) => {
        const sectionTitle = card.querySelector('h2').textContent;
        const fields = card.querySelectorAll('.card > .grid .field input, .card > .grid .field select, .card > .grid-wide .field textarea');
        const sectionLines = [];

        fields.forEach((field) => {
            const formatted = formatValue(field, field.value);
            if (formatted !== '') {
                const label = field.dataset.label || '';
                sectionLines.push(`・${label}：${formatted}`);
            }
        });

        // 投手カード2の場合は変化球リストを反映
        if (currentTab === 'pitcher' && card.querySelector('#pitchList')) {
            const pitchLines = formatPitchRows();
            if (pitchLines.length > 0) {
                sectionLines.push('・持ち球・変化球データ：');
                sectionLines.push(...pitchLines);
            }
        }

        if (sectionLines.length > 0) {
            lines.push(`■ ${sectionTitle}`);
            lines.push(...sectionLines);
            lines.push('');
        }
    });

    const outputBox = document.getElementById('outputText');
    outputBox.value = lines.length <= 2 ? '' : lines.join('\n').trim();
}

function copyOutput() {
    const outputBox = document.getElementById('outputText');
    if (!outputBox.value) {
        alert('まだ何も入力されていません！');
        return;
    }
    outputBox.select();
    outputBox.setSelectionRange(0, 99999);
    navigator.clipboard.writeText(outputBox.value).then(() => {
        const toast = document.getElementById('toast');
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2500);
    });
}

function resetCurrentForm() {
    if (!confirm('現在開いているタブの入力内容をすべて消去しますか？')) return;
    const form = document.getElementById(currentTab === 'batter' ? 'batterForm' : 'pitcherForm');
    form.reset();

    if (currentTab === 'pitcher') {
        const pitchList = document.getElementById('pitchList');
        pitchList.innerHTML = '';
        addPitchRow(null, false);
    }

    saveData();
    generateOutput();
}

function saveData() {
    try {
        const batterData = {};
        document.querySelectorAll('#batterForm [data-label]').forEach((el) => {
            batterData[el.dataset.label] = el.value;
        });

        const pitcherData = {};
        document.querySelectorAll('#pitcherForm [data-label]').forEach((el) => {
            pitcherData[el.dataset.label] = el.value;
        });

        const pitchRows = [];
        document.querySelectorAll('#pitchList .pitch-row').forEach((row) => {
            pitchRows.push({
                name: row.querySelector('.pitch-name')?.value || '',
                usage: row.querySelector('.pitch-usage')?.value || '',
                speed: row.querySelector('.pitch-speed')?.value || '',
                whiff: row.querySelector('.pitch-whiff')?.value || '',
                avg: row.querySelector('.pitch-avg')?.value || ''
            });
        });

        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            currentTab,
            batterData,
            pitcherData,
            pitchRows
        }));
    } catch (e) {
        // プライベートブラウズ等で保存できない場合は無視
    }
}

function loadSavedData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);

        if (saved.batterData) {
            document.querySelectorAll('#batterForm [data-label]').forEach((el) => {
                if (saved.batterData[el.dataset.label] !== undefined) {
                    el.value = saved.batterData[el.dataset.label];
                }
            });
        }

        if (saved.pitcherData) {
            document.querySelectorAll('#pitcherForm [data-label]').forEach((el) => {
                if (saved.pitcherData[el.dataset.label] !== undefined) {
                    el.value = saved.pitcherData[el.dataset.label];
                }
            });
        }

        if (Array.isArray(saved.pitchRows) && saved.pitchRows.length > 0) {
            const pitchList = document.getElementById('pitchList');
            pitchList.innerHTML = '';
            saved.pitchRows.forEach((rowData) => addPitchRow(rowData, false));
        }

        if (saved.currentTab === 'pitcher' || saved.currentTab === 'batter') {
            currentTab = saved.currentTab;
            document.querySelectorAll('.tab-btn').forEach((btn, idx) => {
                btn.classList.toggle('active', (idx === 0 && currentTab === 'batter') || (idx === 1 && currentTab === 'pitcher'));
            });
            document.getElementById('batterForm').classList.toggle('active', currentTab === 'batter');
            document.getElementById('pitcherForm').classList.toggle('active', currentTab === 'pitcher');
        }
    } catch (e) {
        // 読み込みエラー時は無視
    }
}

function escapeAttr(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

document.addEventListener('DOMContentLoaded', init);