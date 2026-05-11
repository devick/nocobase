/**
 * wecom:callback Action — 企业微信回调处理
 *
 * GET:  回调 URL 验证
 * POST: 接收通讯录变更事件
 */

import { Context } from '@nocobase/actions';
import { WecomCallbackService } from '../wecom-callback';
import { WecomSDK } from '../wecom-sdk';
import { WecomSyncService } from '../wecom-sync-service';
import { AuthModel } from '@nocobase/plugin-auth';

/**
 * 获取认证器对应的回调服务实例
 */
async function getCallbackService(ctx: Context): Promise<WecomCallbackService | null> {
  // 从请求头获取认证器名称
  const authenticatorName = ctx.headers['x-authenticator'] as string;
  if (!authenticatorName) {
    return null;
  }

  // 查找认证器
  const authRepo = ctx.db.getRepository('authenticators');
  const authenticator = await authRepo.findOne({
    filter: { name: authenticatorName },
  });

  if (!authenticator || authenticator.authType !== 'WECOM') {
    return null;
  }

  const options = authenticator.options || {};
  const publicOptions = options.public || {};

  const sdk = new WecomSDK({
    corpid: publicOptions.corpid,
    secret: options.secret || publicOptions.secret,
    agentid: publicOptions.agentid,
    callbackToken: options.callback?.token,
    callbackEncodingAesKey: options.callback?.encodingAesKey,
    cache: ctx.cache,
  });

  const syncService = new WecomSyncService({
    db: ctx.db,
    cache: ctx.cache,
    sdk,
    authenticator: authenticator as AuthModel,
  });

  return new WecomCallbackService({
    db: ctx.db,
    sdk,
    syncService,
    authenticator: authenticator as AuthModel,
  });
}

/**
 * 回调 Action
 */
export async function callback(ctx: Context, next: () => Promise<void>) {
  const service = await getCallbackService(ctx);

  if (!service) {
    ctx.throw(400, 'WeCom authenticator not found or not properly configured');
  }

  if (ctx.method === 'GET') {
    // URL 验证
    const { msg_signature, timestamp, nonce, echostr } = ctx.query;
    if (!msg_signature || !timestamp || !nonce || !echostr) {
      ctx.throw(400, 'Missing required parameters for URL verification');
    }

    try {
      const reply = service.verifyURL(
        msg_signature as string,
        timestamp as string,
        nonce as string,
        echostr as string,
      );
      ctx.body = reply;
    } catch (err) {
      ctx.logger.error('[wecom] callback URL verification failed', { error: err.message });
      ctx.throw(403, 'URL verification failed');
    }
  } else {
    // 事件接收
    const { msg_signature, timestamp, nonce } = ctx.query;
    const body = ctx.request.body;

    if (!msg_signature || !timestamp || !nonce) {
      ctx.throw(400, 'Missing required parameters for event processing');
    }

    try {
      // 验证签名
      const encrypt = body?.xml?.Encrypt || body?.Encrypt;
      if (!encrypt) {
        ctx.throw(400, 'Missing encrypted message');
      }

      const sdk = (service as any).sdk as WecomSDK;
      const valid = sdk.verifySignature(
        msg_signature as string,
        timestamp as string,
        nonce as string,
        encrypt,
      );

      if (!valid) {
        ctx.throw(403, 'Signature verification failed');
      }

      // 解密消息
      const { message: decryptedMsg } = sdk.decryptCallbackMsg(encrypt);
      const parsed = JSON.parse(decryptedMsg);

      // 处理事件
      await service.handleEvent(parsed);

      // 企微要求成功处理后返回 "success"
      ctx.body = 'success';
    } catch (err) {
      ctx.logger.error('[wecom] callback event processing failed', { error: err.message });
      ctx.body = 'success'; // 即使处理失败也要返回 success，避免企微重试
    }
  }

  await next();
}
