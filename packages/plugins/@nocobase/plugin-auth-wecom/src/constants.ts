/**
 * NocoBase Plugin: WeCom (Enterprise WeChat) Authentication & User Sync
 * Licensed under AGPL-3.0
 */

// @ts-ignore
import { name } from '../package.json';

/** 认证类型标识，注册到 AuthManager */
export const AUTH_TYPE_WECOM = 'WECOM';

/** 插件命名空间 */
export const namespace = name;

/** 企微 API 基础 URL */
export const WECOM_API_BASE = 'https://qyapi.weixin.qq.com/cgi-bin';

/** access_token 缓存前缀 */
export const TOKEN_CACHE_PREFIX = 'wecom:access_token:';

/** access_token 缓存时间（秒），比企微有效期 7200s 提前 300s 刷新 */
export const TOKEN_CACHE_TTL = 7200 - 300;

/** 同步锁缓存前缀 */
export const SYNC_LOCK_PREFIX = 'wecom:sync_lock:';

/** 同步锁超时时间（秒） */
export const SYNC_LOCK_TTL = 300;
