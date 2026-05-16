const createFileUploaderService = (container) => {
    const { logger } = container.resolve('logger');

    const validFile = (userId, file) => {
        if (!file) throw new Error('No file uploaded');

        const allowedTypes = [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/gif',
            'application/pdf',
            'video/mp4',
            'image/webp', 'image/heic', 'image/svg+xml',
            'audio/mp4', 'audio/mpeg',

            // Word
            'application/msword', // .doc
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx

            // PowerPoint
            'application/vnd.ms-powerpoint', // .ppt
            'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

            // Text
            'text/plain', // .txt
            'text/csv' // .txt
        ];

        if (!allowedTypes.includes(file.mimetype)) throw new Error('Invalid file type');

        // Generate unique file key
        return `uploads/${userId}/${Date.now()}-${file.filename}`;
    };

    const categorizeFile = (mimeType) => {
        const types = {
            'image/jpeg': 'image',
            'image/jpg': 'image',
            'image/png': 'image',
            'image/gif': 'image',
            'image/webp': 'image',
            'image/heic': 'image',
            'image/svg+xml': 'image',
            'video/mp4': 'video',
            'video/hevc': 'video',
            'application/pdf': 'pdf',
            'audio/mp4': 'audio',
            'audio/mpeg': 'audio',

            // Word
            'application/msword': 'docs', // .doc
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docs', // .docx

            // PowerPoint
            'application/vnd.ms-powerpoint': 'file', // .ppt
            'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'file', // .pptx
            'application/vnd.ms-excel': 'file',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'file',

            // Text
            'text/plain': 'file', // .txt
            'text/csv': 'file' // .txt
        };
        return types[mimeType] || 'file';
    };

    const verifyFileOwnership = (userId, fileKey) => {
        const id = fileKey.split('/')[1];
        if (id !== userId) throw new Error('Cannot delete files of other user');
    };

    return {
        async uploadMultipleFiles(userId, files) {
            try {
                logger.info(`Starting file upload for user: ${userId}`);
                const uploadResults = [];

                const s3Client = require('../utils/s3Client');
                const { Upload } = require('@aws-sdk/lib-storage');

                // Process files sequentially using for-await
                for await (const file of files) {
                    try {
                        const fileKey = validFile(userId, file);

                        const upload = new Upload({
                            client: s3Client,
                            params: {
                                Bucket: process.env.S3_BUCKET,
                                Key: fileKey,
                                Body: file.file, // Stream directly
                                ContentType: file.mimetype,
                            },
                        });

                        const result = await upload.done();

                        uploadResults.push({
                            filename: file.filename,
                            key: fileKey,
                            url: result.Location,
                            mimetype: file.mimetype,
                            mediaCategory: categorizeFile(file.mimetype),
                            status: 'success'
                        });

                        logger.debug(`File uploaded successfully: ${file.filename}`);
                    } catch (fileError) {
                        logger.error(`Failed to upload file ${file.filename}:`, fileError);
                        uploadResults.push({
                            filename: file.filename,
                            error: fileError.message,
                            status: 'failed'
                        });
                    }
                }

                logger.info(`File upload completed for user: ${userId}. ${uploadResults.filter(r => r.status === 'success').length}/${uploadResults.length} files uploaded successfully`);
                return uploadResults;
            } catch (error) {
                logger.error('File upload service error:', error);
                throw error;
            }
        },

        async deleteMultipleFiles(userId, keys) {
            try {
                logger.info(`Starting file deletion for user: ${userId}`);
                const s3Client = require('../utils/s3Client');
                const { DeleteObjectsCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");

                const objectsToDelete = [];

                for (const item of keys) {
                    const key = item?.key;

                    // Validate the key
                    if (!key || !key.startsWith('uploads/')) throw new Error('Invalid file key');

                    await s3Client.send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));

                    verifyFileOwnership(userId, key);

                    objectsToDelete.push({ Key: key });
                }

                const result = await s3Client.send(new DeleteObjectsCommand({
                    Bucket: process.env.S3_BUCKET,
                    Delete: { Objects: objectsToDelete, Quiet: true }
                }));

                const success = result.$metadata.httpStatusCode === 200 || result.$metadata.httpStatusCode === 204;
                const message = success ? 'File(s) deleted successfully!' : 'Error while deleting file(s)';

                logger.info(`File deletion completed for user: ${userId}. Status: ${message}`);
                return message;
            } catch (error) {
                logger.error('File deletion service error:', error);
                throw error;
            }
        },

        async getUserFiles(userId, options = {}) {
            try {
                logger.info(`Fetching files for user: ${userId}`);
                const s3Client = require('../utils/s3Client');
                const { ListObjectsV2Command } = require("@aws-sdk/client-s3");

                const { page = 1, limit = 20, category } = options;
                const prefix = `uploads/${userId}/`;

                const result = await s3Client.send(new ListObjectsV2Command({
                    Bucket: process.env.S3_BUCKET,
                    Prefix: prefix,
                    MaxKeys: limit,
                    StartAfter: page > 1 ? `${prefix}${(page - 1) * limit}` : undefined
                }));

                const files = (result.Contents || []).map(file => ({
                    key: file.Key,
                    filename: file.Key.split('/').pop(),
                    size: file.Size,
                    lastModified: file.LastModified,
                    url: `https://${process.env.S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${file.Key}`
                }));

                // Filter by category if specified
                const filteredFiles = category
                    ? files.filter(file => {
                        const mimetype = this.getMimetypeFromFilename(file.filename);
                        return categorizeFile(mimetype) === category;
                    })
                    : files;

                logger.info(`Retrieved ${filteredFiles.length} files for user: ${userId}`);
                return {
                    files: filteredFiles,
                    total: result.KeyCount || 0,
                    page,
                    limit
                };
            } catch (error) {
                logger.error('Get user files service error:', error);
                throw error;
            }
        },

        getMimetypeFromFilename(filename) {
            const extension = filename.split('.').pop().toLowerCase();
            const mimetypes = {
                'jpg': 'image/jpeg',
                'jpeg': 'image/jpeg',
                'png': 'image/png',
                'gif': 'image/gif',
                'pdf': 'application/pdf',
                'mp4': 'video/mp4',
                'webp': 'image/webp',
                'heic': 'image/heic',
                'svg': 'image/svg+xml',
                'mp3': 'audio/mpeg',
                'doc': 'application/msword',
                'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'ppt': 'application/vnd.ms-powerpoint',
                'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'xls': 'application/vnd.ms-excel',
                'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'txt': 'text/plain',
                'csv': 'text/csv'
            };
            return mimetypes[extension] || 'application/octet-stream';
        }
    };
};

module.exports = { createFileUploaderService };