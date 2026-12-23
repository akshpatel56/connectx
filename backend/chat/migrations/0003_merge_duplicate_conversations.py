from collections import defaultdict
from django.db import migrations


def merge_duplicate_direct_conversations(apps, schema_editor):
    """Merge duplicate 1-on-1 conversations between the same pair of users into a single chat."""
    Conversation = apps.get_model("chat", "Conversation")
    ConversationMember = apps.get_model("chat", "ConversationMember")
    Message = apps.get_model("chat", "Message")

    groups_by_pair = defaultdict(list)

    direct_convs = Conversation.objects.filter(is_group=False).order_by("id")
    for conv in direct_convs:
        member_ids = sorted(
            ConversationMember.objects.filter(conversation_id=conv.id).values_list(
                "user_id", flat=True
            )
        )
        if len(member_ids) == 2:
            groups_by_pair[tuple(member_ids)].append(conv)

    for pair, conv_list in groups_by_pair.items():
        if len(conv_list) <= 1:
            continue

        # Keep the conversation with the most recent message activity, fallback to oldest id
        conv_list.sort(key=lambda c: c.id)
        keeper = conv_list[0]
        duplicates = conv_list[1:]
        dup_ids = [d.id for d in duplicates]

        # Move ALL messages (texts, media, voice notes, call bubbles) into keeper
        Message.objects.filter(conversation_id__in=dup_ids).update(
            conversation_id=keeper.id
        )

        # Update keeper.updated_at to the latest message timestamp (or max dup updated_at)
        latest_msg = (
            Message.objects.filter(conversation_id=keeper.id)
            .order_by("-created_at")
            .first()
        )
        if latest_msg:
            Conversation.objects.filter(id=keeper.id).update(
                updated_at=latest_msg.created_at
            )

        # Delete the empty duplicate conversations
        Conversation.objects.filter(id__in=dup_ids).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("chat", "0002_call_call_type_conversation_created_by_and_more"),
    ]

    operations = [
        migrations.RunPython(
            merge_duplicate_direct_conversations,
            reverse_code=migrations.RunPython.noop,
        ),
    ]
