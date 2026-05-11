/**
 * wecom:sync Action — 手动触发同步
 */

import { Context } from '@nocobase/actions';
import { WecomSDK } from '../wecom-sdk';
import { WecomSyncService } from '../wecom-sync-service';
import { AuthModel } from '@nocobase/plugin-auth';

/**
 * 手动触发全量同步
 */
export async function sync(ctx: Context, next: () => Promise<void>) {
  // 从请求头获取认证器名称
  const authenticatorName = ctx.headers['x-authenticator'] as string;
  if (!authenticatorName) {
    ctx.throw(400, 'Missing X-Authenticator header');
  }

  // 查找认证器
  const authRepo = ctx.db.getRepository('authenticators');
  const authenticator = await authRepo.findOne({
    filter: { name: authenticatorName },
  });

  if (!authenticator || authenticator.authType !== 'WECOM') {
    ctx.throw(400, 'WeCom authenticator not found');
  }

  const options = authenticator.options || {};
  const publicOptions = options.public || {};

  const sdk = new WecomSDK({
    corpid: publicOptions.corpid,
    secret: options.secret || publicOptions.secret,
    agentid: publicOptions.agentid,
    cache: ctx.cache,
  });

  const syncService = new WecomSyncService({
    db: ctx.db,
    cache: ctx.cache,
    sdk,
    authenticator: authenticator as AuthModel,
  });

  try {
    const result = await syncService.fullSync();
    ctx.body = {
      success: true,
      data: result,
    };
  } catch (err) {
    ctx.logger.error('[wecom] manual sync failed', { error: err.message });
    ctx.throw(500, `Sync failed: ${err.message}`);
  }

  await next();
}
