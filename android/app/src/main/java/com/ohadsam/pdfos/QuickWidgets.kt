package com.ohadsam.pdfos

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** Pending intent that opens pdfOS on [route] (one of MainActivity's fixed screens). Each route has its own request code so the intents stay distinct. */
internal fun goIntent(context: Context, route: String, code: Int): PendingIntent {
    val open = Intent(context, MainActivity::class.java).setAction(MainActivity.ACTION_GO).putExtra(MainActivity.EXTRA_ROUTE, route).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(context, code, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}

/** Home-screen widget: one tap opens the writer on a new document. */
class WriteWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_write)
            views.setOnClickPendingIntent(R.id.widget_root, goIntent(context, "/write", 21))
            manager.updateAppWidget(id, views)
        }
    }
}

/** Home-screen widget: one tap opens the Convert screen. */
class ConvertWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_convert)
            views.setOnClickPendingIntent(R.id.widget_root, goIntent(context, "/convert", 22))
            manager.updateAppWidget(id, views)
        }
    }
}

/** Home-screen quick bar: Scan, Open a file, New document and Convert side by side. */
class QuickBarWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, appWidgetIds: IntArray) {
        val scan = PendingIntent.getActivity(context, 30, Intent(context, MainActivity::class.java).setAction(MainActivity.ACTION_SCAN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_quick)
            views.setOnClickPendingIntent(R.id.q_scan, scan)
            views.setOnClickPendingIntent(R.id.q_open, goIntent(context, "/", 31))
            views.setOnClickPendingIntent(R.id.q_write, goIntent(context, "/write", 32))
            views.setOnClickPendingIntent(R.id.q_convert, goIntent(context, "/convert", 33))
            manager.updateAppWidget(id, views)
        }
    }
}
