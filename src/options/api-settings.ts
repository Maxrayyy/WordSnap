import { sendMessage, MessageType } from '../shared/messages';
import type { Settings, TriggerMode } from '../shared/types';
import { PROVIDER_PRESETS } from '../shared/constants';

export function initApiSettings(container: HTMLElement): void {
  renderForm(container);
  loadSettings(container);
}

function renderForm(container: HTMLElement): void {
  container.innerHTML = `
    <div class="form-group">
      <label>API 厂商预设</label>
      <select id="provider-preset">
        <option value="">自定义</option>
        ${PROVIDER_PRESETS.map((p) => `<option value="${p.name}">${p.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>API Endpoint</label>
      <input type="text" id="api-endpoint" placeholder="https://api.openai.com/v1">
    </div>
    <div class="form-group">
      <label>API Key</label>
      <div style="position:relative">
        <input type="password" id="api-key" placeholder="sk-...">
        <button id="toggle-key" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;font-size:14px">👁</button>
      </div>
    </div>
    <div class="form-group">
      <label>模型名称</label>
      <input type="text" id="model-name" placeholder="gpt-4o-mini">
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn btn-primary" id="save-settings">保存设置</button>
      <button class="btn btn-secondary" id="test-connection">测试连接</button>
    </div>
    <div id="settings-status"></div>
    <div class="settings-section">
      <h3>触发方式</h3>
      <div class="checkbox-group">
        <label><input type="checkbox" id="trigger-icon" checked> 划词图标</label>
        <label><input type="checkbox" id="trigger-shortcut"> 快捷键 (Alt+T)</label>
        <label><input type="checkbox" id="trigger-contextmenu"> 右键菜单</label>
      </div>
    </div>
  `;

  setupEventListeners(container);
}

function setupEventListeners(container: HTMLElement): void {
  container.querySelector('#provider-preset')?.addEventListener('change', (e) => {
    const name = (e.target as HTMLSelectElement).value;
    const preset = PROVIDER_PRESETS.find((p) => p.name === name);
    if (preset) {
      (container.querySelector('#api-endpoint') as HTMLInputElement).value = preset.endpoint;
      (container.querySelector('#model-name') as HTMLInputElement).value = preset.model;
    }
  });

  container.querySelector('#toggle-key')?.addEventListener('click', () => {
    const input = container.querySelector('#api-key') as HTMLInputElement;
    input.type = input.type === 'password' ? 'text' : 'password';
  });

  container.querySelector('#save-settings')?.addEventListener('click', async () => {
    const settings: Partial<Settings> = {
      provider: (container.querySelector('#provider-preset') as HTMLSelectElement).value,
      apiEndpoint: (container.querySelector('#api-endpoint') as HTMLInputElement).value,
      apiKey: (container.querySelector('#api-key') as HTMLInputElement).value,
      model: (container.querySelector('#model-name') as HTMLInputElement).value,
      triggerModes: getTriggerModes(container),
    };

    try {
      await sendMessage(MessageType.UPDATE_SETTINGS, { settings });
      showStatus(container, '设置已保存', 'success');
    } catch (err) {
      showStatus(container, `保存失败: ${(err as Error).message}`, 'error');
    }
  });

  container.querySelector('#test-connection')?.addEventListener('click', async () => {
    showStatus(container, '测试中...', 'success');
    try {
      await sendMessage(MessageType.TRANSLATE, { text: 'hello' });
      showStatus(container, '连接成功！', 'success');
    } catch (err) {
      showStatus(container, `连接失败: ${(err as Error).message}`, 'error');
    }
  });
}

function getTriggerModes(container: HTMLElement): TriggerMode[] {
  const modes: TriggerMode[] = [];
  if ((container.querySelector('#trigger-icon') as HTMLInputElement).checked) modes.push('icon');
  if ((container.querySelector('#trigger-shortcut') as HTMLInputElement).checked) modes.push('shortcut');
  if ((container.querySelector('#trigger-contextmenu') as HTMLInputElement).checked) modes.push('contextMenu');
  return modes;
}

async function loadSettings(container: HTMLElement): Promise<void> {
  try {
    const result = await sendMessage(MessageType.GET_SETTINGS, {} as Record<string, never>);
    const s = result.settings;

    if (s.provider) {
      (container.querySelector('#provider-preset') as HTMLSelectElement).value = s.provider;
    }
    (container.querySelector('#api-endpoint') as HTMLInputElement).value = s.apiEndpoint;
    (container.querySelector('#api-key') as HTMLInputElement).value = s.apiKey;
    (container.querySelector('#model-name') as HTMLInputElement).value = s.model;

    (container.querySelector('#trigger-icon') as HTMLInputElement).checked = s.triggerModes.includes('icon');
    (container.querySelector('#trigger-shortcut') as HTMLInputElement).checked = s.triggerModes.includes('shortcut');
    (container.querySelector('#trigger-contextmenu') as HTMLInputElement).checked = s.triggerModes.includes('contextMenu');
  } catch {
    // Use defaults shown in the form
  }
}

function showStatus(container: HTMLElement, message: string, type: 'success' | 'error'): void {
  const el = container.querySelector('#settings-status')!;
  el.className = `status-message status-${type}`;
  el.textContent = message;
}
