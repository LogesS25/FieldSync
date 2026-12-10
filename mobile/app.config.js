module.exports = ({ config }) => {
  const hostedBuild = process.env.FIELDSYNC_HOSTED_BUILD === '1';
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (hostedBuild) {
    const endpoint = URL.canParse(apiUrl ?? '') ? new URL(apiUrl) : null;
    if (!endpoint || endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
      endpoint.origin !== apiUrl || !endpoint.hostname.includes('.') ||
      /(^|\.)(localhost|local|test|invalid)$/.test(endpoint.hostname) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(endpoint.hostname)) {
      throw new Error('Hosted builds require EXPO_PUBLIC_API_URL to be a public HTTPS origin without a path.');
    }
  }

  return {
    ...config,
    extra: {
      ...config.extra,
      ...(hostedBuild ? { apiUrl, allowSelfRegistration: false } : {}),
    },
  };
};
