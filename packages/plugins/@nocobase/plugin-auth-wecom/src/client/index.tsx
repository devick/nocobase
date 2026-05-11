/**
 * PluginAuthWecomClient — 企业微信认证与用户同步插件（客户端入口）
 *
 * 注册 WECOM 认证类型到认证系统，提供：
 * - SignInButton: 扫码登录按钮（底部按钮区域）
 * - SignInForm: H5 免登表单（Tab 内表单区域）
 * - AdminSettingsForm: 管理后台配置表单
 */

import { Plugin } from '@nocobase/client';
import AuthPlugin from '@nocobase/plugin-auth/client';
import { WecomScanButton } from './SigninButton';
import { WecomH5Form } from './SigninForm';
import { WecomOptions } from './Options';
import { AUTH_TYPE_WECOM } from '../constants';

export class PluginAuthWecomClient extends Plugin {
  async load() {
    // 获取认证插件实例
    const auth = this.app.pm.get(AuthPlugin);
    if (!auth) {
      this.app.logger.warn('[wecom] @nocobase/plugin-auth is required');
      return;
    }

    // 注册 WECOM 认证类型
    auth.registerType(AUTH_TYPE_WECOM, {
      components: {
        // 扫码登录按钮 — 显示在登录页底部按钮区域
        SignInButton: WecomScanButton,
        // H5 免登表单 — 显示在登录页 Tab 表单区域
        SignInForm: WecomH5Form,
        // 管理后台配置表单
        AdminSettingsForm: WecomOptions,
      },
    });
  }
}

export default PluginAuthWecomClient;
