import { AppContext, error, json } from '../../lib/env';

export const onRequestPost = async (ctx: AppContext) => {
  const user = ctx.data.user!;
  const form = await ctx.request.formData();
  const file = form.get('file');
  if (!file || !(file instanceof File)) return error(400, 'file_required');

  const key = `${user.id}/${Date.now()}-${file.name}`;
  await ctx.env.FILES.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
  });

  const url = `${ctx.env.PUBLIC_BUCKET_URL}/${key}`;
  return json({ key, url }, { status: 201 });
};
