/**
 * WecomH5Form — 企业微信内 H5 免登表单组件
 *
 * 在企微内置浏览器中自动获取授权 code 并登录，
 * 非企微浏览器中显示提示信息。
 */

import React, { useEffect, useState } from 'react';
import { Button, Result, Spin, message } from 'antd';
import { useAPIClient, useCurrentUserContext } from '@nocobase/client';
import { Authenticator, useRedirect } from '@nocobase/plugin-auth/client';
import { AUTH_TYPE_WECOM } from '../constants';

/**
 * 检测是否在企业微信内置浏览器中
 */
function isWeComBrowser(): boolean {
  const ua = navigator.userAgent.toLowerCase();
  return ua.includes('wxwork');
}

export const WecomH5Form: React.FC<{ authenticator: Authenticator }> = (props) => {
  const { authenticator } = props;
  const { name, options } = authenticator;
  const api = useAPIClient();
  const redirect = useRedirect();
  const { refreshAsync } = useCurrentUserContext();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isInWecom, setIsInWecom] = useState(false);

  useEffect(() => {
    if (!isWeComBrowser()) {
      setLoading(false);
      return;
    }

    setIsInWecom(true);
    handleAutoLogin();
  }, []);

  const handleAutoLogin = async () => {
    try {
      const corpid = options?.corpid;
      const agentid = options?.agentid;

      if (!corpid) {
        setError('企业微信未配置 (缺少 CorpID)');
        setLoading(false);
        return;
      }

      // 动态加载企微 jsapi
      await loadWecomScript();

      // @ts-ignore
      if (!window.wx) {
        setError('企业微信 JSAPI 加载失败');
        setLoading(false);
        return;
      }

      // @ts-ignore
      wx.agentConfig({
        corpid,
        agentid,
        getTimeStamp: () => Math.floor(Date.now() / 1000).toString(),
        getNonceStr: () => Math.random().toString(36).substring(2, 15),
        success: async (res: any) => {
          try {
            const { data } = await api.auth.signIn({ code: res.code }, name);
            if (data?.data?.token) {
              await refreshAsync();
              redirect();
            } else {
              setError('登录失败：未获取到有效令牌');
            }
          } catch (err: any) {
            setError(`登录失败：${err?.response?.data?.errors?.[0]?.message || err.message}`);
          } finally {
            setLoading(false);
          }
        },
        fail: (err: any) => {
          setError(`企业微信授权失败：${err.errMsg || '未知错误'}`);
          setLoading(false);
        },
      });
    } catch (err: any) {
      setError(`自动登录失败：${err.message}`);
      setLoading(false);
    }
  };

  if (!isInWecom && !loading) {
    // 非企微浏览器 → 显示提示
    return (
      <Result
        status="warning"
        title="请在企业微信中打开"
        subTitle="此登录方式仅支持在企业微信内置浏览器中使用"
      />
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '40px 0' }}>
        <Spin size="large" />
        <div style={{ marginTop: 16, color: '#999' }}>正在通过企业微信登录...</div>
      </div>
    );
  }

  if (error) {
    return (
      <Result
        status="error"
        title="登录失败"
        subTitle={error}
        extra={[
          <Button key="retry" type="primary" onClick={handleAutoLogin}>
            重试
          </Button>,
        ]}
      />
    );
  }

  return null;
};

/**
 * 动态加载企微 jsapi 脚本
 */
function loadWecomScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    // @ts-ignore
    if (window.wx) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://res.wx.qq.com/open/js/jweixin-1.2.0.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load WeCom JSAPI'));
    document.head.appendChild(script);
  });
}
