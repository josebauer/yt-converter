
import { readdir, stat, statfs } from "node:fs/promises";
import path from "node:path";
import { getPositiveNumber } from "./conversionLimitsService.js";

const tempDir = path.resolve("temp");
const MB = 1024 * 1024;

async function getDirectorySize(directory: string): Promise<number> {
    const entries = await readdir(directory, {
        withFileTypes: true
    });

    let totalSize = 0;

    for (const entry of entries) {
        const entryPath = path.join(directory, entry.name);

        try {
            if (entry.isDirectory()) {
                totalSize += await getDirectorySize(entryPath);
            } else if (entry.isFile()) {
                const fileStats = await stat(entryPath);

                totalSize += fileStats.size;
            }
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
                throw error;
            }
        }
    }

    return totalSize;
}

export async function getStorageInfo() {
    const usedBytes = await getDirectorySize(tempDir);

    const filesystem = await statfs(tempDir);

    const availableBytes =
        filesystem.bavail * filesystem.bsize;

    return {
        usedMB: usedBytes / MB,
        availableMB: availableBytes / MB
    };
}

export async function hasAvailableStorage(): Promise<boolean> {
    const maxStorage = getPositiveNumber(
        process.env.MAX_TEMP_STORAGE_MB,
        1024
    );

    const minFreeDisk = getPositiveNumber(
        process.env.MIN_FREE_DISK_MB,
        512
    );

    const maxFileSize = getPositiveNumber(
        process.env.MAX_FILE_SIZE_MB,
        200
    );

    const storage = await getStorageInfo();

    // Estimate space for source files, merging and output.
    const estimatedRequiredMB = maxFileSize * 3;

    return (
        storage.usedMB + estimatedRequiredMB <= maxStorage &&
        storage.availableMB >= minFreeDisk + estimatedRequiredMB
    );
}
