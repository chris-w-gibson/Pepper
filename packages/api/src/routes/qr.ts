import { FastifyPluginAsync } from 'fastify';
import { QRCodeService } from '../services/qr-code.service';
import type { UserId } from '@pepper/shared';

const qrCodeService = new QRCodeService();

interface GenerateQRResponse {
  qrCodeUrl: string;
  profileUrl: string;
  shareableUrl: string;
  base64Image?: string;
}

interface ShareDataResponse {
  qrCodeUrl: string;
  profileUrl: string;
  shareableUrl: string;
  shareText: string;
  deepLink: string;
}

const qrRoutes: FastifyPluginAsync = async (fastify) => {
  // AC1: Generate QR code for user profile
  fastify.get<{ Reply: GenerateQRResponse }>(
    '/generate',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { includeBase64 } = request.query as { includeBase64?: string };
      const shouldIncludeBase64 = includeBase64 === 'true';

      const qrData = await qrCodeService.generateProfileQRCode(userId);

      const response: GenerateQRResponse = {
        qrCodeUrl: qrData.qrCodeUrl,
        profileUrl: qrData.profileUrl,
        shareableUrl: qrData.shareableUrl,
      };

      // AC4: QR image can be saved to camera roll
      if (shouldIncludeBase64) {
        response.base64Image = await qrCodeService.getQRCodeAsBase64(userId);
      }

      return reply.send(response);
    },
  );

  // Get complete share data including QR code
  fastify.get<{ Reply: ShareDataResponse }>(
    '/share-data',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const shareData = await qrCodeService.getProfileShareData(userId);

      return reply.send({
        qrCodeUrl: shareData.qrCode.qrCodeUrl,
        profileUrl: shareData.qrCode.profileUrl,
        shareableUrl: shareData.qrCode.shareableUrl,
        shareText: shareData.shareText,
        deepLink: shareData.deepLink,
      });
    },
  );

  // Get QR code as image (for direct download)
  fastify.get(
    '/download',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const base64Image = await qrCodeService.getQRCodeAsBase64(userId);

      // Remove data URL prefix to get raw base64
      const base64Data = base64Image.replace(/^data:image\/png;base64,/, '');
      const imageBuffer = Buffer.from(base64Data, 'base64');

      return reply
        .type('image/png')
        .header('Content-Disposition', 'attachment; filename="pepper-profile-qr.png"')
        .send(imageBuffer);
    },
  );

  // AC2: Handle QR code scan - redirect to app or web
  fastify.get('/scan/:username', async (request, reply) => {
    const { username } = request.params as { username: string };
    const userAgent = request.headers['user-agent'] || '';

    // Check if the request is from a mobile device
    const isMobile = /Mobile|Android|iPhone|iPad/i.test(userAgent);

    if (isMobile) {
      // Try to open in app first
      const appUrl = `pepper://user/${username}`;
      const storeUrl =
        userAgent.includes('iPhone') || userAgent.includes('iPad')
          ? 'https://apps.apple.com/app/pepper-dating'
          : 'https://play.google.com/store/apps/details?id=com.pepper.dating';

      // Use a meta refresh to attempt app launch, then fallback to store
      const html = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <title>Opening Pepper...</title>
            <meta http-equiv="refresh" content="0; url=${appUrl}">
            <style>
              body { 
                font-family: -apple-system, sans-serif; 
                text-align: center; 
                padding: 50px;
                background: #FF6B6B;
                color: white;
              }
              .logo { font-size: 48px; margin-bottom: 20px; }
              a { color: white; text-decoration: underline; }
            </style>
          </head>
          <body>
            <div class="logo">🌶️</div>
            <h1>Opening Pepper...</h1>
            <p>If the app doesn't open automatically, <a href="${storeUrl}">download Pepper</a></p>
            <script>
              setTimeout(function() {
                window.location.href = "${storeUrl}";
              }, 2000);
            </script>
          </body>
          </html>
        `;

      return reply.type('text/html').send(html);
    } else {
      // Desktop: redirect to web profile
      return reply.redirect(`https://pepper.app/user/${username}`);
    }
  });

  // Handle username change webhook (internal use)
  fastify.post(
    '/username-changed',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        // Ensure this is an internal/admin request
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Forbidden' });
        }
      },
    },
    async (request, reply) => {
      const { userId, oldUsername, newUsername } = request.body as {
        userId: string;
        oldUsername: string;
        newUsername: string;
      };

      // AC3: QR regenerates on username change
      await qrCodeService.handleUsernameChange(userId as UserId, oldUsername, newUsername);

      return reply.send({ success: true });
    },
  );
};

export default qrRoutes;
