/**
 * WecomSDK — 企业微信 API 封装
 *
 * 提供 access_token 缓存管理、用户身份验证、通讯录读取、回调消息解密等能力。
 */

import { Cache } from '@nocobase/cache';
import axios from 'axios';
import crypto from 'crypto';
import { WECOM_API_BASE, TOKEN_CACHE_PREFIX, TOKEN_CACHE_TTL, namespace } from '../constants';

// ========== 类型定义 ==========

export interface WecomConfig {
  corpid: string;
  secret: string;
  agentid?: string;
  callbackToken?: string;
  callbackEncodingAesKey?: string;
}

export interface WecomUserIdentity {
  UserId: string;
  DeviceId: string;
  /** 企业微信内H5免登时返回的 user_ticket */
  user_ticket?: string;
}

export interface WecomUserInfo {
  userid: string;
  name: string;
  mobile?: string;
  email?: string;
  department?: number[];
  main_department?: number;
  position?: string;
  status?: number;
  avatar?: string;
  [key: string]: any;
}

export interface WecomDept {
  id: number;
  name: string;
  parentid: number;
  order?: number;
  [key: string]: any;
}

export interface WecomDeptUser {
  userid: string;
  name: string;
  department?: number[];
  [key: string]: any;
}

export interface CallbackMessage {
  ToUserName: string;
  FromUserName: string;
  CreateTime: number;
  MsgType: string;
  Event: string;
  ChangeType?: string;
  [key: string]: any;
}

// ========== SDK 实现 ==========

export class WecomSDK {
  private corpid: string;
  private secret: string;
  private agentid: string;
  private callbackToken?: string;
  private callbackEncodingAesKey?: string;
  private cache: Cache;

  constructor(config: WecomConfig & { cache: Cache }) {
    this.corpid = config.corpid;
    this.secret = config.secret;
    this.agentid = config.agentid || '';
    this.callbackToken = config.callbackToken;
    this.callbackEncodingAesKey = config.callbackEncodingAesKey;
    this.cache = config.cache;
  }

  // ---------- access_token 管理 ----------

  private getCacheKey(): string {
    return `${TOKEN_CACHE_PREFIX}${this.corpid}:${this.agentid}`;
  }

  /**
   * 获取 access_token，自动缓存
   */
  async getAccessToken(): Promise<string> {
    const cacheKey = this.getCacheKey();
    const cached = await this.cache.get(cacheKey);
    if (cached) {
      return cached as string;
    }

    const resp = await this.request('GET', '/gettoken', {
      corpid: this.corpid,
      corpsecret: this.secret,
    });

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getAccessToken failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    const token = resp.access_token as string;
    await this.cache.set(cacheKey, token, TOKEN_CACHE_TTL);
    return token;
  }

  // ---------- 用户身份验证 ----------

  /**
   * 根据 OAuth2 授权码获取用户身份（适用于扫码登录和H5免登）
   */
  async getUserIdByCode(code: string): Promise<WecomUserIdentity> {
    const token = await this.getAccessToken();
    const resp = await this.request('GET', '/auth/getuserinfo', {
      access_token: token,
      code,
    });

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getUserIdByCode failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    return {
      UserId: resp.UserId,
      DeviceId: resp.DeviceId,
      user_ticket: resp.user_ticket,
    };
  }

  /**
   * 获取访问用户身份（通过 user_ticket）
   */
  async getUserDetailByTicket(userTicket: string): Promise<{ userid: string; name: string; [key: string]: any }> {
    const token = await this.getAccessToken();
    const resp = await this.request('POST', '/auth/getuserdetail', {
      access_token: token,
      user_ticket: userTicket,
    });

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getUserDetailByTicket failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    return resp;
  }

  // ---------- 通讯录读取 ----------

  /**
   * 读取用户详细信息
   */
  async getUserInfo(userid: string): Promise<WecomUserInfo> {
    const token = await this.getAccessToken();
    const resp = await this.request('GET', '/user/get', {
      access_token: token,
      userid,
    });

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getUserInfo failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    return resp as WecomUserInfo;
  }

  /**
   * 获取部门列表
   */
  async getDepartmentList(id?: number): Promise<WecomDept[]> {
    const token = await this.getAccessToken();
    const params: Record<string, any> = { access_token: token };
    if (id !== undefined) {
      params.id = id;
    }

    const resp = await this.request('GET', '/department/list', params);

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getDepartmentList failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    return resp.department as WecomDept[];
  }

  /**
   * 获取部门成员详情
   */
  async getDepartmentUserList(deptId: number): Promise<WecomUserInfo[]> {
    const token = await this.getAccessToken();
    const resp = await this.request('GET', '/user/list', {
      access_token: token,
      department_id: deptId,
    });

    if (resp.errcode !== 0) {
      throw new Error(`[wecom] getDepartmentUserList failed: ${resp.errmsg} (errcode: ${resp.errcode})`);
    }

    return resp.userlist as WecomUserInfo[];
  }

  // ---------- 回调消息解密 ----------

  /**
   * 验证回调 URL（GET 请求）
   * @returns 解密后的 echostr 明文
   */
  verifyCallbackURL(msgSignature: string, timestamp: string, nonce: string, echostr: string): string {
    const signature = this.generateSignature(timestamp, nonce, echostr);
    if (signature !== msgSignature) {
      throw new Error('[wecom] callback URL verification failed: signature mismatch');
    }
    return this.decrypt(echostr);
  }

  /**
   * 解密回调消息体
   */
  decryptCallbackMsg(encrypt: string): { message: string; random: Buffer; msgLen: number } {
    const decrypted = this.decrypt(encrypt);
    // 企微加密消息格式: random(16) + msgLen(4) + msg + corpid
    const buf = Buffer.from(decrypted, 'utf-8');
    const msgLen = buf.readUInt32BE(16);
    const message = buf.slice(20, 20 + msgLen).toString('utf-8');
    const receivedCorpid = buf.slice(20 + msgLen).toString('utf-8');

    if (receivedCorpid !== this.corpid) {
      throw new Error('[wecom] callback message corpid mismatch');
    }

    return { message, random: buf.slice(0, 16), msgLen };
  }

  /**
   * 验证回调签名
   */
  verifySignature(msgSignature: string, timestamp: string, nonce: string, encrypt: string): boolean {
    const signature = this.generateSignature(timestamp, nonce, encrypt);
    return signature === msgSignature;
  }

  // ---------- 内部方法 ----------

  /**
   * 生成签名
   */
  private generateSignature(timestamp: string, nonce: string, echostr: string): string {
    if (!this.callbackToken) {
      throw new Error('[wecom] callback token is not configured');
    }
    const parts = [this.callbackToken, timestamp, nonce, echostr].sort();
    const sha1 = crypto.createHash('sha1').update(parts.join('')).digest('hex');
    return sha1;
  }

  /**
   * AES 解密（企微回调使用 AES-256-CBC）
   */
  private decrypt(encrypted: string): string {
    if (!this.callbackEncodingAesKey) {
      throw new Error('[wecom] callback encoding AES key is not configured');
    }

    // 企微 EncodingAESKey 是 Base64 编码后补了一个 = 号，需先解码
    const aesKey = Buffer.from(this.callbackEncodingAesKey + '=', 'base64');
    const iv = aesKey.slice(0, 16);

    const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, iv);
    decipher.setAutoPadding(false);

    const encryptedBuf = Buffer.from(encrypted, 'base64');
    let decrypted = Buffer.concat([decipher.update(encryptedBuf), decipher.final()]);

    // 去除 PKCS#7 填充
    const pad = decrypted[decrypted.length - 1];
    decrypted = decrypted.slice(0, decrypted.length - pad);

    return decrypted.toString('utf-8');
  }

  /**
   * 发送 HTTP 请求到企微 API
   */
  private async request(method: string, path: string, params: Record<string, any>): Promise<any> {
    const url = `${WECOM_API_BASE}${path}`;
    const config: any = {
      method: method.toLowerCase(),
      url,
      timeout: 10000,
    };

    if (method.toUpperCase() === 'GET') {
      config.params = params;
    } else {
      // POST 请求：access_token 作为 query，其余作为 body
      const { access_token, ...body } = params;
      config.params = access_token ? { access_token } : {};
      config.data = body;
    }

    const resp = await axios(config);

    if (!resp.data) {
      throw new Error(`[wecom] API request failed: empty response from ${path}`);
    }

    return resp.data;
  }
}
