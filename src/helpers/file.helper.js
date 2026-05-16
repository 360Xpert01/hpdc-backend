function validFile(userId, file) {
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
}

function categorizeFile(mimeType) {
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
    }
    return types[mimeType] || 'file';
}

async function uploadMultipleFiles(userId, files) {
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

            //   // Progress handler with correct scope
            // upload.on('httpUploadProgress', (progress) => {
            //     uploadedBytes = progress.loaded;
            //     console.log(`${file.filename}: ${uploadedBytes} bytes uploaded`);
            // });

            const result = await upload.done();

            uploadResults.push({
                filename: file.filename,
                key: fileKey,
                url: result.Location,
                mimetype: file.mimetype,
                mediaCategory: categorizeFile(file.mimetype),
                // size: progress.loaded,
                status: 'success'
            });
        } catch (fileError) {
            // console.log(fileError)
            uploadResults.push({
                filename: file.filename,
                error: fileError.message,
                status: 'failed'
            });
        }
    }
    return uploadResults;
}

function verifyFileOwnerShip(userId, fileKey) {
    const id = fileKey.split('/')[1];
    if (id !== userId) throw new Error('Cannot delete files of other user');
}

async function deleteMultipleFiles(userId, keys) {
    const s3Client = require('../utils/s3Client');
    const { DeleteObjectsCommand, HeadObjectCommand } = require("@aws-sdk/client-s3");

    const objectsToDelete = [];

    for (const item of keys) {
        const key = item?.key;

        // Validate the key
        if (!key || !key.startsWith('uploads/')) throw new Error('Invalid file key');

        await s3Client.send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));

        verifyFileOwnerShip(userId, key);

        objectsToDelete.push({ Key: key });
    }


    const result = await s3Client.send(new DeleteObjectsCommand({
        Bucket: process.env.S3_BUCKET,
        Delete: { Objects: objectsToDelete, Quiet: true }
    }));
    
    return result.$metadata.httpStatusCode === '200' || '204' ? 'File(s) deleted!' : 'Error while deleting file(s)';



    // await s3Client.send(new HeadObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    // await s3Client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
}


module.exports = { validFile, uploadMultipleFiles, verifyFileOwnerShip, deleteMultipleFiles }