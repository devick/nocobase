/**
 * 国际化 — 中文/英文翻译
 */

import { i18n } from 'i18next';

const enUS = {
  'Corp ID': 'Corp ID',
  'Agent ID': 'Agent ID',
  'Secret': 'Secret',
  'Allow sign up automatically': 'Allow sign up automatically',
  'Automatically create NocoBase user when WeCom user signs in for the first time':
    'Automatically create NocoBase user when WeCom user signs in for the first time',
  'Enable auto sync': 'Enable auto sync',
  'Periodically sync WeCom contacts to NocoBase': 'Periodically sync WeCom contacts to NocoBase',
  'Sync interval (seconds)': 'Sync interval (seconds)',
  'Minimum 300s, recommended 3600s (1 hour)': 'Minimum 300s, recommended 3600s (1 hour)',
  'Callback Configuration': 'Callback Configuration',
  'Callback Token': 'Callback Token',
  'Used for WeCom callback signature verification': 'Used for WeCom callback signature verification',
  'EncodingAESKey': 'EncodingAESKey',
  '43-character Base64 key for callback message encryption':
    '43-character Base64 key for callback message encryption',
  'Field Mapping': 'Field Mapping',
  'Map WeCom user fields to NocoBase user fields': 'Map WeCom user fields to NocoBase user fields',
  'Enterprise ID from WeCom admin console': 'Enterprise ID from WeCom admin console',
  'Application Agent ID from WeCom admin console': 'Application Agent ID from WeCom admin console',
  'Application Secret from WeCom admin console. Keep it safe!':
    'Application Secret from WeCom admin console. Keep it safe!',
  'WeCom': 'WeCom',
  'Missing authorization code': 'Missing authorization code',
  'WeCom is not configured properly': 'WeCom is not configured properly',
  'WeCom authentication failed': 'WeCom authentication failed',
  'Failed to get WeCom user info': 'Failed to get WeCom user info',
  'Auto sign-up is not allowed, please contact administrator':
    'Auto sign-up is not allowed, please contact administrator',
};

const zhCN = {
  'Corp ID': '企业ID',
  'Agent ID': '应用ID',
  'Secret': '应用密钥',
  'Allow sign up automatically': '自动注册',
  'Automatically create NocoBase user when WeCom user signs in for the first time':
    '首次企业微信登录时自动创建 NocoBase 用户',
  'Enable auto sync': '启用自动同步',
  'Periodically sync WeCom contacts to NocoBase': '定期将企业微信通讯录同步到 NocoBase',
  'Sync interval (seconds)': '同步间隔（秒）',
  'Minimum 300s, recommended 3600s (1 hour)': '最小 300 秒，建议 3600 秒（1小时）',
  'Callback Configuration': '回调配置',
  'Callback Token': '回调 Token',
  'Used for WeCom callback signature verification': '用于企业微信回调签名验证',
  'EncodingAESKey': '消息加密密钥',
  '43-character Base64 key for callback message encryption': '43 位 Base64 编码的消息加密密钥',
  'Field Mapping': '字段映射',
  'Map WeCom user fields to NocoBase user fields': '将企微用户字段映射到 NocoBase 用户字段',
  'Enterprise ID from WeCom admin console': '企业微信管理后台的企业 ID',
  'Application Agent ID from WeCom admin console': '企业微信管理后台的应用 Agent ID',
  'Application Secret from WeCom admin console. Keep it safe!': '企业微信管理后台的应用密钥，请妥善保管！',
  'WeCom': '企业微信',
  'Missing authorization code': '缺少授权码',
  'WeCom is not configured properly': '企业微信未正确配置',
  'WeCom authentication failed': '企业微信认证失败',
  'Failed to get WeCom user info': '获取企业微信用户信息失败',
  'Auto sign-up is not allowed, please contact administrator': '未开启自动注册，请联系管理员',
};

export default { 'en-US': enUS, 'zh-CN': zhCN };
