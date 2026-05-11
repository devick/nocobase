/**
 * WecomScanButton — 企业微信扫码登录按钮组件
 *
 * 作为 SignInButton 注册到认证系统，
 * 点击后跳转到企业微信 OAuth2 授权页面进行扫码登录。
 */

import React, { useCallback } from 'react';
import { Button, message } from 'antd';
import { useAPIClient, useCurrentUserContext } from '@nocobase/client';
import { Authenticator, useRedirect } from '@nocobase/plugin-auth/client';
import { AUTH_TYPE_WECOM } from '../constants';

/**
 * 生成随机 state 参数，用于 CSRF 防护
 */
function generateState(): string {
  const array = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(array);
  } else {
    // Fallback for older browsers
    for (let i = 0; i < array.length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * 检测是否在企业微信内置浏览器中
 */
function isWeComBrowser(): boolean {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('wxwork');
}

export const WecomScanButton: React.FC<{ authenticator: Authenticator }> = (props) => {
  const { authenticator } = props;
  const { name, options } = authenticator;
  const api = useAPIClient();
  const redirect = useRedirect();
  const { refreshAsync } = useCurrentUserContext();

  const handleClick = useCallback(async () => {
    const corpid = options?.corpid;
    const agentid = options?.agentid;

    if (!corpid) {
      message.error('企业微信未配置 (缺少 CorpID)');
      return;
    }

    // 如果在企微内置浏览器中 → 尝试 H5 免登
    if (isWeComBrowser()) {
      try {
        // 引入企微 jsapi
        // @ts-ignore
        await loadWecomScript();

        // @ts-ignore
        if (window.wx) {
          // @ts-ignore
          wx.agentConfig({
            corpid,
            agentid,
            getTimeStamp: () => Math.floor(Date.now() / 1000).toString(),
            getNonceStr: () => generateState(),
            success: async (res: any) => {
              try {
                // 使用 jsapi 获取的 code 登录
                const { data } = await api.auth.signIn({ code: res.code }, name);
                if (data?.data?.token) {
                  await refreshAsync();
                  redirect();
                }
              } catch (err) {
                message.error('企业微信登录失败');
              }
            },
            fail: (err: any) => {
              message.error(`企业微信授权失败: ${err.errMsg}`);
            },
          });
        }
      } catch (err) {
        message.error('企业微信 JSAPI 加载失败');
      }
      return;
    }

    // 外部浏览器 → OAuth2 扫码登录
    const redirectUri = encodeURIComponent(`${window.location.origin}/api/wecom:callback`);
    const state = generateState();

    // 存储 state 用于回调验证
    sessionStorage.setItem('wecom_oauth_state', state);
    sessionStorage.setItem('wecom_authenticator', name);
    sessionStorage.setItem('wecom_redirect', window.location.pathname);

    const authUrl =
      `https://open.work.weixin.qq.com/wwopen/sso/qrConnect?appid=${corpid}` +
      `&agentid=${agentid || ''}&redirect_uri=${redirectUri}&state=${state}`;

    window.location.href = authUrl;
  }, [authenticator, api, redirect, refreshAsync]);

  return (
    <Button
      block
      icon={<WeComIcon />}
      onClick={handleClick}
      style={{
        height: 40,
        fontSize: 14,
        borderRadius: 6,
        border: '1px solid #07C160',
        color: '#07C160',
        background: '#fff',
      }}
    >
      企业微信登录
    </Button>
  );
};

/**
 * 企微图标（SVG）
 */
const WeComIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="#07C160"
    style={{ marginRight: 8, verticalAlign: 'middle' }}
  >
    <path d="M15.85 7.26c-.25-.04-.5-.06-.75-.06-3.45 0-6.25 2.56-6.25 5.72 0 .83.2 1.62.57 2.33l-.72 2.15 2.32-.68c.68.32 1.43.5 2.22.5.21 0 .41-.01.61-.04a4.87 4.87 0 0 1-.22-1.45c0-2.87 2.59-5.2 5.78-5.2.21 0 .42.01.62.03A5.7 5.7 0 0 0 15.85 7.26zm-2.63 3.5c-.35 0-.63-.26-.63-.58s.28-.58.63-.58.63.26.63.58-.28.58-.63.58zm-3.75 0c-.35 0-.63-.26-.63-.58s.28-.58.63-.58.63.26.63.58-.28.58-.63.58zM21.5 15.79c0-2.59-2.43-4.69-5.43-4.69s-5.43 2.1-5.43 4.69 2.43 4.69 5.43 4.69c.62 0 1.22-.1 1.77-.27l1.84.53-.58-1.7c.32-.6.5-1.27.5-1.98 0-.09 0-.18-.01-.27h.01c0-.1.01-.2.01-.3zm-7.47-1.16c-.28 0-.5-.21-.5-.47s.22-.47.5-.47.5.21.5.47-.22.47-.5.47zm3.63 0c-.28 0-.5-.21-.5-.47s.22-.47.5-.47.5.21.5.47-.22.47-.5.47z" />
  </svg>
);

/**
 * 动态加载企微 jsapi 脚本
 */
function loadWecomScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).wx) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://res.wx.qq.com/open/js/jweixin-1.2.0.js';
    script.onload = () => {
      const agentScript = document.createElement('script');
      agentScript.src = 'https://res.wx.qq.com/open/js/jweixin-1.2.0.js';
      agentScript.onload = () => resolve();
      agentScript.onerror = () => reject(new Error('Failed to load wx agent script'));
      document.head.appendChild(agentScript);
    };
    script.onerror = () => reject(new Error('Failed to load wx script'));
    document.head.appendChild(script);
  });
}
