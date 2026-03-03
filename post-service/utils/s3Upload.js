const AWS = require('aws-sdk');
const multer = require('multer');
const multerS3 = require('multer-s3');
const path = require('path');

// Configure AWS
AWS.config.update({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

const s3 = new AWS.S3();

// Configure multer for S3 upload
const uploadImage = multer({
  storage: multerS3({
    s3: s3,
    bucket: process.env.S3_BUCKET_NAME || 'social-media-uploads',
    acl: 'public-read',
    contentType: multerS3.AUTO_CONTENT_TYPE,
    metadata: (req, file, cb) => {
      cb(null, {
        fieldName: file.fieldname,
        userId: req.user?.userId || 'anonymous',
        uploadTime: new Date().toISOString()
      });
    },
    key: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const ext = path.extname(file.originalname);
      const filename = `posts/${req.user?.userId || 'anonymous'}/${uniqueSuffix}${ext}`;
      cb(null, filename);
    }
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp|heic/;
    const mimetype = allowedTypes.test(file.mimetype);
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());

    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Only image files are allowed (JPEG, PNG, GIF, WEBP, HEIC)'));
  }
});

// Delete image from S3
const deleteImage = async (imageUrl) => {
  try {
    if (!imageUrl || !imageUrl.includes('amazonaws.com')) {
      return;
    }

    // Extract key from URL
    const urlParts = imageUrl.split('/');
    const key = urlParts.slice(3).join('/');

    await s3.deleteObject({
      Bucket: process.env.S3_BUCKET_NAME || 'social-media-uploads',
      Key: key
    }).promise();

    console.log('✅ Image deleted from S3:', key);
  } catch (error) {
    console.error('❌ Error deleting image from S3:', error);
  }
};

// Generate signed URL for temporary access
const generateSignedUrl = async (imageUrl, expiresIn = 3600) => {
  try {
    if (!imageUrl || !imageUrl.includes('amazonaws.com')) {
      return imageUrl;
    }

    const urlParts = imageUrl.split('/');
    const key = urlParts.slice(3).join('/');

    const signedUrl = await s3.getSignedUrlPromise('getObject', {
      Bucket: process.env.S3_BUCKET_NAME || 'social-media-uploads',
      Key: key,
      Expires: expiresIn
    });

    return signedUrl;
  } catch (error) {
    console.error('❌ Error generating signed URL:', error);
    return imageUrl;
  }
};

module.exports = {
  uploadImage,
  deleteImage,
  generateSignedUrl
};