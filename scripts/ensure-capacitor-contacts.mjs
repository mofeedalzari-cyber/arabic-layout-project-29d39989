import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const root = join(process.cwd(), 'android');
if (!existsSync(root)) process.exit(0);
const manifestPath = join(root, 'app/src/main/AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!/<application\b/.test(manifest) || !/<manifest\b/.test(manifest)) throw new Error('AndroidManifest.xml غير صالح');
manifest = manifest.replace(/\s*<uses-permission\b[^>]*android:name=["']android\.permission\.(READ|WRITE)_CONTACTS["'][^>]*\/?>(?:\s*<\/uses-permission>)?/g, '');
if (!manifest.includes('xmlns:tools=')) manifest = manifest.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
manifest = manifest.replace(/<application\b/, '<uses-permission android:name="android.permission.READ_CONTACTS" tools:node="remove" />\n<uses-permission android:name="android.permission.WRITE_CONTACTS" tools:node="remove" />\n<application');
writeFileSync(manifestPath, manifest);
const gradle = readFileSync(join(root, 'app/build.gradle'), 'utf8');
const pkg = gradle.match(/applicationId\s+["']([^"']+)["']/)?.[1];
if (!pkg) throw new Error('لم يتم العثور على هوية التطبيق');
const folder = join(root, 'app/src/main/java', ...pkg.split('.'));
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, 'KartiContactPickerPlugin.java'), `package ${pkg};
import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.provider.ContactsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
@CapacitorPlugin(name = "KartiContactPicker")
public class KartiContactPickerPlugin extends Plugin {
    @PluginMethod public void pickContact(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        try { startActivityForResult(call, intent, "selected"); }
        catch (Exception e) { call.reject("PICKER_UNAVAILABLE"); }
    }
    @ActivityCallback private void selected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject cancelled = new JSObject(); cancelled.put("cancelled", true); call.resolve(cancelled); return;
        }
        String[] fields = {ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER};
        try (Cursor cursor = getContext().getContentResolver().query(data.getData(), fields, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) { call.reject("EMPTY_CONTACT"); return; }
            JSObject selected = new JSObject(); selected.put("name", cursor.getString(0)); selected.put("phone", cursor.getString(1)); call.resolve(selected);
        } catch (Exception e) { call.reject("CONTACT_READ_FAILED"); }
    }
}
`);
function walk(path) { return existsSync(path) ? readdirSync(path, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(path, e.name)) : [join(path, e.name)]) : []; }
const activity = walk(join(root, 'app/src/main/java')).find(p => /MainActivity\.(java|kt)$/.test(p));
if (!activity) throw new Error('لم يتم العثور على MainActivity لتسجيل منتقي جهة الاتصال');
let source = readFileSync(activity, 'utf8').replace(/^import getcapacitor\.community\.contacts\.ContactsPlugin;?\s*$/gm, '').replace(/\s*registerPlugin\(ContactsPlugin(?:\.class|::class\.java)\);?/g, '');
if (!source.includes('registerPlugin(KartiContactPickerPlugin')) {
    if (activity.endsWith('.java')) {
        if (!source.includes('import android.os.Bundle;')) source = source.replace(/(package\s+[^;]+;)/, '$1\nimport android.os.Bundle;');
        if (source.includes('super.onCreate(savedInstanceState);')) source = source.replace('super.onCreate(savedInstanceState);', 'registerPlugin(KartiContactPickerPlugin.class);\n        super.onCreate(savedInstanceState);');
        else source = source.replace(/(class\s+MainActivity\s+extends\s+BridgeActivity\s*\{)/, '$1\n@Override public void onCreate(Bundle savedInstanceState) { registerPlugin(KartiContactPickerPlugin.class); super.onCreate(savedInstanceState); }');
    } else {
        if (!source.includes('import android.os.Bundle')) source = source.replace(/(package[^\n]+\n)/, '$1import android.os.Bundle\n');
        if (source.includes('super.onCreate(savedInstanceState)')) source = source.replace('super.onCreate(savedInstanceState)', 'registerPlugin(KartiContactPickerPlugin::class.java)\n        super.onCreate(savedInstanceState)');
        else source = source.replace(/(class\s+MainActivity\s*:\s*BridgeActivity\(\)\s*\{)/, '$1\noverride fun onCreate(savedInstanceState: Bundle?) { registerPlugin(KartiContactPickerPlugin::class.java); super.onCreate(savedInstanceState) }');
    }
}
if (!source.includes('registerPlugin(KartiContactPickerPlugin')) throw new Error('تعذر تسجيل منتقي جهة الاتصال');
writeFileSync(activity, source);
console.log('تم تجهيز منتقي جهة واحدة دون صلاحية دفتر جهات الاتصال.');
