import { Form, Head } from '@inertiajs/react';
import PilotProfileController from '@/actions/App/Http/Controllers/Settings/PilotProfileController';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { edit } from '@/routes/pilot-profile';

type PilotProfile = {
    callsign: string;
    role: string | null;
    notes: string | null;
};

type PageProps = {
    pilotProfile: PilotProfile | null;
};

export default function PilotProfileSettings({ pilotProfile }: PageProps) {
    return (
        <>
            <Head title="Ship profile" />

            <h1 className="sr-only">Ship profile</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Ship profile"
                    description="Tell HINOHIKARI who it's talking to"
                />

                <Form
                    {...PilotProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="callsign">Callsign</Label>

                                <Input
                                    id="callsign"
                                    className="mt-1 block w-full"
                                    defaultValue={pilotProfile?.callsign ?? ''}
                                    name="callsign"
                                    required
                                    placeholder="e.g. Koshihikari"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.callsign}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="role">Role</Label>

                                <Input
                                    id="role"
                                    className="mt-1 block w-full"
                                    defaultValue={pilotProfile?.role ?? ''}
                                    name="role"
                                    placeholder="e.g. Vesk gunner"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.role}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="notes">Notes for HINOHIKARI</Label>

                                <textarea
                                    id="notes"
                                    name="notes"
                                    rows={3}
                                    className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 flex w-full rounded-md border bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:ring-[3px] md:text-sm"
                                    defaultValue={pilotProfile?.notes ?? ''}
                                    placeholder="e.g. always cracks jokes about his pet space-cat"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.notes}
                                />
                            </div>

                            <div className="flex items-center gap-4">
                                <Button disabled={processing}>Save</Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>
        </>
    );
}

PilotProfileSettings.layout = {
    breadcrumbs: [
        {
            title: 'Ship profile',
            href: edit(),
        },
    ],
};
