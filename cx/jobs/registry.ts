// Importing a task module registers it. The worker imports this file so every
// task is known before it starts taking jobs.
import "@/lib/trigger/dataroom-change-notification";
import "@/lib/trigger/dataroom-upload-notification";
import "@/lib/trigger/pdf-to-image-route";
import "@/cx/jobs/notify-view";
import "@/cx/jobs/scheduled";
